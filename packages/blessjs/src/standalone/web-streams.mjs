// Pull one chunk ahead by default. The renderer waits for native write completion
// before requesting another. Push sources must respect controller.desiredSize.
export class ReadableStream {
  #source
  #limit
  #queue = []
  #reads = []
  #state = 'readable'
  #error
  #closing = false
  #reader
  #started = false
  #pulling = false
  #again = false
  #disturbed = false
  #controller

  constructor(source = {}, strategy = {}) {
    if (source.type !== undefined || strategy.size !== undefined)
      throw new TypeError('Standalone supports default readable streams with a chunk-count high water mark.')
    this.#limit = strategy.highWaterMark === undefined ? 1 : Number(strategy.highWaterMark)
    if (!Number.isFinite(this.#limit) || this.#limit < 0) throw new RangeError('Invalid high water mark.')
    this.#source = source
    const stream = this
    this.#controller = {
      get desiredSize() {
        if (stream.#state === 'errored') return null
        return stream.#state === 'closed' ? 0 : stream.#limit - stream.#queue.length
      },
      enqueue: chunk => {
        this.#assertOpen()
        if (this.#reads.length) this.#reads.shift().resolve({done:false,value:chunk})
        else this.#queue.push(chunk)
        this.#pull()
      },
      close: () => {
        this.#assertOpen()
        this.#closing = true
        if (!this.#queue.length) this.#finish()
      },
      error: error => this.#finish('errored', error)
    }
    Promise.resolve(source.start?.(this.#controller)).then(() => {
      this.#started = true
      this.#pull()
    }, this.#controller.error)
  }
  #assertOpen() {
    if (this.#state !== 'readable' || this.#closing) throw new TypeError('Stream is closed.')
  }
  #finish(state = 'closed', error) {
    if (this.#state !== 'readable') return
    this.#state = state
    this.#error = error
    this.#queue.length = 0
    for (const pending of this.#reads) {
      if (state === 'errored') pending.reject(error)
      else pending.resolve({done:true,value:undefined})
    }
    this.#reads.length = 0
    this.#reader?.settle(state, error)
  }
  #pull() {
    if (!this.#started || this.#state !== 'readable' || this.#closing || !this.#source.pull) return
    if (!this.#reads.length && this.#queue.length >= this.#limit) return
    if (this.#pulling) { this.#again = true; return }
    this.#pulling = true
    try {
      Promise.resolve(this.#source.pull(this.#controller)).then(() => {
        this.#pulling = false
        if (this.#again) {
          this.#again = false
          this.#pull()
        }
      }, this.#controller.error)
    } catch (error) { this.#controller.error(error) }
  }
  #read() {
    this.#disturbed = true
    if (this.#state === 'errored') return Promise.reject(this.#error)
    if (this.#state === 'closed') return Promise.resolve({done:true,value:undefined})
    if (this.#queue.length) {
      const value = this.#queue.shift()
      if (this.#closing && !this.#queue.length) this.#finish()
      else this.#pull()
      return Promise.resolve({done:false,value})
    }
    return new Promise((resolve, reject) => {
      this.#reads.push({resolve,reject})
      this.#pull()
    })
  }
  async #cancel(reason) {
    this.#disturbed = true
    if (this.#state === 'errored') throw this.#error
    if (this.#state === 'closed') return
    this.#finish()
    await this.#source.cancel?.(reason)
  }
  get locked() { return !!this.#reader }
  get disturbed() { return this.#disturbed }
  cancel(reason) {
    if (this.locked) return Promise.reject(new TypeError('Stream already has a reader.'))
    return this.#cancel(reason)
  }
  getReader(options = {}) {
    if (this.locked || options.mode !== undefined) throw new TypeError('Expected an unlocked default stream.')
    let settle
    const closed = new Promise((resolve, reject) => {
      settle = (state, error) => state === 'errored' ? reject(error) : resolve()
    })
    closed.catch(() => {})
    if (this.#state !== 'readable') settle(this.#state, this.#error)
    const handle = {settle}
    this.#reader = handle
    const released = () => Promise.reject(new TypeError('Reader released.'))
    return {
      closed,
      read: () => this.#reader !== handle ? released() : this.#read(),
      cancel: reason => this.#reader !== handle ? released() : this.#cancel(reason),
      releaseLock: () => {
        if (this.#reader !== handle) return
        const error = new TypeError('Reader released.')
        this.#reader = undefined
        for (const item of this.#reads) item.reject(error)
        this.#reads.length = 0
        settle('errored', error)
      }
    }
  }
  async *[Symbol.asyncIterator]() {
    const reader = this.getReader()
    try {
      while (true) {
        const result = await reader.read()
        if (result.done) return
        yield result.value
      }
    } finally {
      if (this.#state === 'readable') await reader.cancel()
      reader.releaseLock()
    }
  }
}
