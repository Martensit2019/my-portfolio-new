import { database } from '../../db'
import { activeConsent } from '../../services/consents'
import { httpError } from '../../utils/http'
export default defineEventHandler(async () => {
  try {
    const document = await activeConsent(database())
    return { version: document.version, content: document.documentContent, isTest: document.isTest }
  } catch (error) { httpError(error) }
})
