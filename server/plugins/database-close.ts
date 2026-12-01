import { closeDatabase } from '../db'
export default defineNitroPlugin(nitro => {
  nitro.hooks.hook('close', closeDatabase)
})
