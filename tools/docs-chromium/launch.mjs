import chromium from '@sparticuz/chromium'

export async function launchOptions() {
  return { args: chromium.args, executablePath: await chromium.executablePath() }
}
