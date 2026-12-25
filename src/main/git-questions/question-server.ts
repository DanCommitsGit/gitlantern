import { randomBytes } from 'node:crypto'
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net'

const MAX_QUESTION_BYTES = 64 * 1024
const QUESTION_TIMEOUT_MILLISECONDS = 10_000

export interface AskpassRequest {
    prompt: string
    // SSH_ASKPASS_PROMPT, empty when unset.
    promptKind: string
    // The process id of the program that ran the script, which is '1' when a Windows program ran it.
    askingProcess: string
}

/** Resolves to the answer, or null to cancel. `signal` aborts when nothing waits for the answer anymore. */
export type AskpassHandler = (request: AskpassRequest, signal: AbortSignal) => Promise<string | null>

export interface Registration {
    port: number
    token: string
    /** Stops answering the token, and withdraws its open questions. */
    unregister(): void
}

interface Registered {
    handler: AskpassHandler
    sockets: Set<Socket>
}

// The script sends the token, SSH_ASKPASS_PROMPT, its parent's process id and the prompt's length in bytes, each on a
// line, and then the prompt.
function readRequest(data: Buffer): (AskpassRequest & { token: string }) | null {
    const lines: string[] = []
    let start = 0
    while (lines.length < 4) {
        const end = data.indexOf('\n', start)
        if (end === -1) return null
        lines.push(data.toString('utf8', start, end))
        start = end + 1
    }
    const [token, promptKind, askingProcess, length] = lines
    const end = start + Number(length)
    if (data.length < end) return null
    return { token, promptKind, askingProcess, prompt: data.toString('utf8', start, end) }
}

/** Listens on this computer for the questions the askpass script sends. Listening starts with the first token. */
export class QuestionServer {
    private listening: Promise<Server> | null = null
    private readonly registered = new Map<string, Registered>()

    constructor(private readonly questionTimeoutMilliseconds = QUESTION_TIMEOUT_MILLISECONDS) {}

    async register(handler: AskpassHandler): Promise<Registration> {
        this.listening ??= this.listen()
        const server = await this.listening
        const token = randomBytes(32).toString('hex')
        const registered: Registered = { handler, sockets: new Set() }
        this.registered.set(token, registered)
        return {
            port: (server.address() as AddressInfo).port,
            token,
            unregister: () => {
                this.registered.delete(token)
                for (const socket of registered.sockets) socket.destroy()
            }
        }
    }

    async close(): Promise<void> {
        const server = await this.listening
        this.listening = null
        server?.close()
    }

    private listen(): Promise<Server> {
        return new Promise((resolve, reject) => {
            const server = createServer((socket) => this.receive(socket))
            server.once('error', (error) => {
                this.listening = null
                reject(error)
            })
            server.listen(0, '127.0.0.1', () => {
                server.unref()
                resolve(server)
            })
        })
    }

    private receive(socket: Socket): void {
        const withdrawn = new AbortController()
        let data = Buffer.alloc(0)
        const timer = setTimeout(() => socket.destroy(), this.questionTimeoutMilliseconds)
        socket.on('error', () => undefined)
        socket.on('close', () => {
            clearTimeout(timer)
            withdrawn.abort()
        })
        const read = (chunk: Buffer): void => {
            data = Buffer.concat([data, chunk])
            if (data.length > MAX_QUESTION_BYTES) {
                socket.destroy()
                return
            }
            const request = readRequest(data)
            if (request === null) return
            clearTimeout(timer)
            socket.off('data', read)
            // Reading on lets the socket report that the other end has gone.
            socket.resume()
            const registered = this.registered.get(request.token)
            if (registered === undefined) {
                socket.destroy()
                return
            }
            registered.sockets.add(socket)
            socket.once('close', () => registered.sockets.delete(socket))
            void registered.handler(request, withdrawn.signal).then(
                (answer) => socket.end(answer === null ? 'cancel\n' : `ok\n${answer}\n`),
                () => socket.destroy()
            )
        }
        socket.on('data', read)
    }
}
