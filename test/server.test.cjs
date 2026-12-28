const assert = require('node:assert/strict')
const { test } = require('node:test')

const { Env } = require('../src/Env')
const { Server } = require('../src/Server')

test('stop releases the port for another default server', async () => {
  const env = { ...Env.getEnv(), HOST: '127.0.0.1', PORT: 0 }
  const first = new Server(env)
  await first.start()
  const listener = first.fastifyServer.server.server
  const { port } = listener.address()
  await first.stop()
  assert.equal(listener.listening, false)

  const second = new Server({ ...env, PORT: port })
  try {
    await second.start()
    assert.equal(second.fastifyServer.server.server.address().port, port)
  } finally {
    await second.stop()
  }
})

test('an injected server handles start and stop without registering plugins', async () => {
  const calls = []
  const injected = {
    start: async () => calls.push('start'),
    stop: async () => calls.push('stop'),
  }
  const server = new Server(undefined, undefined, undefined, injected)
  await server.start()
  await server.stop()
  await server.stop()
  assert.deepEqual(calls, ['start', 'stop'])
})
