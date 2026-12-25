import { parentPort, workerData } from 'node:worker_threads'
import { prepareHost } from './executable.mjs'

const { template, tmp, descriptor } = workerData
parentPort.postMessage(prepareHost(template,tmp,true,descriptor))
