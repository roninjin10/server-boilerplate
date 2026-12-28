const assert = require('node:assert/strict')
const { test } = require('node:test')
const { Counter, register } = require('prom-client')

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

test('concurrent listeners expose metrics without clearing the host registry', async () => {
  const env = { ...Env.getEnv(), HOST: '127.0.0.1', PORT: 0 }
  const first = new Server(env)
  const second = new Server(env)
  const hostMetric = new Counter({ name: 'host_total', help: 'Host events' })
  hostMetric.inc()
  try {
    await first.start()
    await second.start()
    for (const server of [first, second]) {
      const metrics = await server.fastifyServer.server.inject('/metrics')
      assert.equal(metrics.statusCode, 200)
      assert.match(metrics.body, /^process_cpu_user_seconds_total /m)
      assert.match(
        metrics.body,
        /^# TYPE http_request_duration_seconds histogram$/m,
      )
      assert.match(
        metrics.body,
        /^# TYPE http_request_summary_seconds summary$/m,
      )
      assert.match(metrics.body, /^host_total 1$/m)
    }
  } finally {
    await Promise.all([first.stop(), second.stop()])
    register.removeSingleMetric('host_total')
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
