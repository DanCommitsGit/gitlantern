/** Reads LevelDB's variable-length integers and length-prefixed slices from `bytes`, moving `position` past each one. */
export class ByteReader {
    position: number

    constructor(
        readonly bytes: Buffer,
        position = 0
    ) {
        this.position = position
    }

    get isDone(): boolean {
        return this.position >= this.bytes.length
    }

    varint(): number {
        let value = 0
        for (let shift = 0; ; shift += 7) {
            const byte = this.bytes[this.position++]
            if (byte === undefined || shift > 49) throw new Error('Unreadable varint')
            value += (byte & 0x7f) * 2 ** shift
            if (byte < 0x80) return value
        }
    }

    slice(length: number): Buffer {
        if (this.position + length > this.bytes.length) throw new Error('Slice runs past the end')
        const slice = this.bytes.subarray(this.position, this.position + length)
        this.position += length
        return slice
    }

    lengthPrefixed(): Buffer {
        return this.slice(this.varint())
    }
}
