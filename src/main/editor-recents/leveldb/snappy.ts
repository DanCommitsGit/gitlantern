/** The bytes that Snappy-compressed `input` stands for. Throws when `input` isn't valid Snappy data. */
export function decompressSnappy(input: Uint8Array): Buffer {
    let position = 0
    let length = 0
    for (let shift = 0; ; shift += 7) {
        const byte = input[position++]
        if (byte === undefined || shift > 28) throw new Error('Snappy data has no valid length')
        length += (byte & 0x7f) * 2 ** shift
        if (byte < 0x80) break
    }
    // A copy element expands at most about 21 times, so a longer length means damaged data.
    if (length > input.length * 32) throw new Error('Snappy length is longer than the data can hold')
    const output = Buffer.alloc(length)
    let written = 0
    while (position < input.length) {
        const tag = input[position++]
        const kind = tag & 3
        if (kind === 0) {
            let literalLength = tag >> 2
            if (literalLength >= 60) {
                const lengthBytes = literalLength - 59
                literalLength = Buffer.from(input.subarray(position, position + lengthBytes)).readUIntLE(
                    0,
                    lengthBytes
                )
                position += lengthBytes
            }
            literalLength += 1
            if (position + literalLength > input.length || written + literalLength > length)
                throw new Error('Snappy literal runs past the end')
            output.set(input.subarray(position, position + literalLength), written)
            position += literalLength
            written += literalLength
            continue
        }
        let copyLength: number
        let offset: number
        if (kind === 1) {
            copyLength = ((tag >> 2) & 7) + 4
            offset = ((tag >> 5) << 8) | input[position++]
        } else {
            copyLength = (tag >> 2) + 1
            const offsetBytes = kind === 2 ? 2 : 4
            offset = Buffer.from(input.subarray(position, position + offsetBytes)).readUIntLE(0, offsetBytes)
            position += offsetBytes
        }
        if (offset === 0 || offset > written || written + copyLength > length)
            throw new Error('Snappy copy points outside the data')
        // The source and destination can overlap, which repeats the bytes, so the copy goes one byte at a time.
        for (let i = 0; i < copyLength; i++, written++) output[written] = output[written - offset]
    }
    if (written !== length) throw new Error('Snappy data is shorter than its length')
    return output
}
