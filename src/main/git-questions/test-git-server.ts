import { spawn } from 'node:child_process'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { testGitPath } from '../git/test-repository'

export interface TestGitServer {
    /** Such as http://127.0.0.1:50000, serving the bare repositories in the folder it was given. */
    address: string
    close(): void
}

// Hands a request to git http-backend, which speaks CGI.
function serveGit(projectRoot: string, request: IncomingMessage, response: ServerResponse): void {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1')
    const backend = spawn(testGitPath(), ['http-backend'], {
        env: {
            ...process.env,
            GIT_PROJECT_ROOT: projectRoot,
            GIT_HTTP_EXPORT_ALL: '1',
            PATH_INFO: url.pathname,
            QUERY_STRING: url.search.slice(1),
            REQUEST_METHOD: request.method,
            CONTENT_TYPE: request.headers['content-type'] ?? '',
            HTTP_CONTENT_ENCODING: request.headers['content-encoding'] ?? '',
            GIT_PROTOCOL: request.headers['git-protocol']?.toString() ?? '',
            // http-backend accepts a push only from a signed-in user.
            REMOTE_USER: 'tester'
        }
    })
    request.pipe(backend.stdin)
    const chunks: Buffer[] = []
    backend.stdout.on('data', (chunk: Buffer) => chunks.push(chunk))
    backend.on('close', () => {
        const output = Buffer.concat(chunks)
        const headerEnd = output.indexOf('\r\n\r\n')
        for (const line of output.toString('utf8', 0, headerEnd).split('\r\n')) {
            const [name, value] = line.split(': ')
            if (name === 'Status') response.statusCode = Number.parseInt(value, 10)
            else response.setHeader(name, value)
        }
        response.end(output.subarray(headerEnd + 4))
    })
}

/** A git server over HTTP that asks for `username` and `password` with Basic authentication. */
export async function startTestGitServer(
    projectRoot: string,
    username: string,
    password: string
): Promise<TestGitServer> {
    const expected = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`
    const server: Server = createServer((request, response) => {
        if (request.headers.authorization !== expected) {
            response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="test"' }).end()
            return
        }
        serveGit(projectRoot, request, response)
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    return {
        address: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
        close: () => {
            server.closeAllConnections()
            server.close()
        }
    }
}
