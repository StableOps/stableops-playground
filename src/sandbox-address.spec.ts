import { StableOpsError } from '@stableops/api-sdk'
import { describe, expect, it, vi } from 'vitest'

import { base58Decode } from './base58'
import {
  demoSandboxAddress,
  demoSandboxAddressForChain,
  importSandboxAddress,
} from './sandbox-address'

describe('demoSandboxAddress', () => {
  it('生成合法的 0x + 40 hex 地址', () => {
    expect(demoSandboxAddress('base-sepolia:demo_1')).toMatch(/^0x[0-9a-f]{40}$/)
  })

  it('同种子确定性（import 幂等）', () => {
    expect(demoSandboxAddress('base-sepolia:demo_1')).toBe(
      demoSandboxAddress('base-sepolia:demo_1'),
    )
  })

  it('不同订单生成不同地址（每单独立地址，避免共享错配）', () => {
    const a = demoSandboxAddress('base-sepolia:demo_1')
    const b = demoSandboxAddress('base-sepolia:demo_2')
    const c = demoSandboxAddress('base-sepolia:demo_3')
    expect(new Set([a, b, c]).size).toBe(3)
  })
})

describe('demoSandboxAddressForChain', () => {
  it('EVM 链与 demoSandboxAddress 一致（0x+40hex）', async () => {
    const seed = 'base-sepolia:demo_x'
    expect(await demoSandboxAddressForChain('base-sepolia', seed)).toBe(demoSandboxAddress(seed))
    expect(await demoSandboxAddressForChain('ethereum-sepolia', 'ethereum-sepolia:demo_x')).toMatch(
      /^0x[0-9a-f]{40}$/u,
    )
  })

  it('TRON Nile 生成合法 T 地址（base58check 解码 25 字节、0x41 前缀）', async () => {
    const addr = await demoSandboxAddressForChain('tron-nile', 'tron-nile:demo_x')
    expect(addr.startsWith('T')).toBe(true)
    const dec = base58Decode(addr)
    expect(dec.length).toBe(25)
    expect(dec[0]).toBe(0x41)
  })

  it('Solana devnet 生成 32 字节 base58 pubkey', async () => {
    const addr = await demoSandboxAddressForChain('solana-devnet', 'solana-devnet:demo_x')
    expect(base58Decode(addr).length).toBe(32)
  })

  it('同种子确定（幂等）', async () => {
    expect(await demoSandboxAddressForChain('tron-nile', 's')).toBe(
      await demoSandboxAddressForChain('tron-nile', 's'),
    )
  })
})

describe('importSandboxAddress', () => {
  const input = {
    apiKey: 'sk_sandbox_test',
    baseUrl: 'https://api.example.test///',
    merchantOrderId: 'checkout_demo_1',
    chains: ['base-sepolia', 'ethereum-sepolia', 'base-sepolia'],
  }

  it('按链去重并为每条链导入订单专属地址', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockImplementation(async () =>
        Response.json({ imported: 1, addresses: [] }, { status: 201 }),
      )
    await importSandboxAddress({ ...input, fetchImpl })

    expect(fetchImpl).toHaveBeenCalledTimes(2)
    for (const [index, chain] of (['base-sepolia', 'ethereum-sepolia'] as const).entries()) {
      const [url, init] = fetchImpl.mock.calls[index]!
      expect(url).toBe('https://api.example.test/v1/addresses/import')
      expect(init?.method).toBe('POST')
      expect(init?.headers).toMatchObject({ authorization: 'Bearer sk_sandbox_test' })
      expect(JSON.parse(init?.body as string)).toEqual({
        addresses: [
          {
            chain,
            address: await demoSandboxAddressForChain(chain, `${chain}:${input.merchantOrderId}`),
            label: `playground-${input.merchantOrderId}`,
          },
        ],
        mode: 'single',
      })
    }
  })

  it.each([
    [402, 'plan_quota_exceeded', 'plan quota exceeded: merchant_addresses (limit 20)'],
    [403, 'forbidden', 'API key cannot import addresses'],
    [400, 'validation_error', 'invalid address format for chain'],
  ])('保留导入失败的状态和原因（%s），停止后续导入', async (status, code, message) => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => Response.json({ code, message }, { status }))
    const result = importSandboxAddress({ ...input, fetchImpl })
    await expect(result).rejects.toBeInstanceOf(StableOpsError)
    await expect(result).rejects.toMatchObject({ status, code, message })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('非 JSON 错误响应仍按失败处理', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockImplementation(
        async () =>
          new Response('upstream unavailable', { status: 502, statusText: 'Bad Gateway' }),
      )
    await expect(importSandboxAddress({ ...input, fetchImpl })).rejects.toMatchObject({
      status: 502,
      message: 'Bad Gateway',
    })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('保留地址配额接口的原始错误详情', async () => {
    const body = {
      statusCode: 402,
      error: 'plan_quota_exceeded',
      message: 'plan quota exceeded: merchant_addresses (limit 20)',
      quota: 'merchant_addresses',
      limit: 20,
    }
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => Response.json(body, { status: 402 }))
    await expect(importSandboxAddress({ ...input, fetchImpl })).rejects.toMatchObject({
      status: 402,
      message: body.message,
      details: body,
    })
  })

  it('网络失败仍向调用方报告', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(importSandboxAddress({ ...input, fetchImpl })).rejects.toMatchObject({
      code: 'network_error',
      message: 'Failed to fetch',
    })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})
