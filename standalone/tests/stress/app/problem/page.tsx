export function load() { return Promise.reject(new Error('PRIVATE-BLESS-LOADER')) }
export default function Broken() { return <p>unreachable</p> }
