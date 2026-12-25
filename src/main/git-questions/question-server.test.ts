import { connect, type Socket } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QuestionServer, type AskpassHandler } from './question-server'

let server: QuestionServer

afterEach(async () => {
    await server.close()
})

function send(port: number, token: string, prompt: string, length = Buffer.byteLength(prompt)): Socket {
    const socket = connect(port, '127.0.0.1', () => {
        socket.write(`${token}\n\n42\n${length}\n${prompt}`)
    })
    socket.on('error', () => undefined)
    return socket
}

function replyTo(socket: Socket): Promise<string> {
    let reply = ''
    socket.on('data', (chunk) => (reply += chunk.toString()))
    return new Promise((resolve) => socket.on('close', () => resolve(reply)))
}

describe('QuestionServer', () => {
    it('hands the question to the handler and sends its answer', async () => {
        server = new QuestionServer()
        const handler = vi.fn<AskpassHandler>().mockResolvedValue('secret')
        const { port, token } = await server.register(handler)

        const reply = await replyTo(send(port, token, 'Pässword:\nsecond line'))

        expect(reply).toBe('ok\nsecret\n')
        expect(handler).toHaveBeenCalledWith(
            expect.objectContaining({ prompt: 'Pässword:\nsecond line', askingProcess: '42' }),
            expect.any(AbortSignal)
        )
    })

    it('closes a connection with an unknown token without an answer', async () => {
        server = new QuestionServer()
        const handler = vi.fn<AskpassHandler>().mockResolvedValue('secret')
        const { port, unregister, token } = await server.register(handler)

        expect(await replyTo(send(port, 'wrong', 'Password:'))).toBe('')
        unregister()
        expect(await replyTo(send(port, token, 'Password:'))).toBe('')
        expect(handler).not.toHaveBeenCalled()
    })

    it('withdraws a question whose connection closes', async () => {
        server = new QuestionServer()
        let socket: Socket | null = null
        const withdrawn = new Promise<void>((resolve) => {
            void server
                .register((_request, signal) => {
                    signal.addEventListener('abort', () => resolve())
                    socket?.destroy()
                    return new Promise(() => undefined)
                })
                .then(({ port, token }) => (socket = send(port, token, 'Password:')))
        })

        await withdrawn
    })

    it('closes a connection that sends too much', async () => {
        server = new QuestionServer()
        const handler = vi.fn<AskpassHandler>().mockResolvedValue('secret')
        const { port, token } = await server.register(handler)

        expect(await replyTo(send(port, token, 'a'.repeat(70_000)))).toBe('')
        expect(handler).not.toHaveBeenCalled()
    })

    it('closes a connection that takes too long to send its question', async () => {
        server = new QuestionServer(100)
        const handler = vi.fn<AskpassHandler>().mockResolvedValue('secret')
        const { port, token } = await server.register(handler)

        expect(await replyTo(send(port, token, 'Pass', 100))).toBe('')
        expect(handler).not.toHaveBeenCalled()
    })
})
