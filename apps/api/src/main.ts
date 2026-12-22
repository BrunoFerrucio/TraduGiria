import { env, production, setting } from './config.js'
import { connect } from './store.js'
import { createApp } from './app.js'
import { refresh } from './dictionary.js'
import { enabledModels, scout, translator } from './ai.js'

const port = setting('PORT', 3001, 65535)
const host = production ? '0.0.0.0' : '127.0.0.1'
const store = await connect()
const models = enabledModels()
await refresh(store.db)
const api = createApp(
  store.db,
  models.length ? translator(store.db, models) : undefined,
  env.ADMIN_PASSWORD,
  scout(store.db, models),
)

const server = api.listen(port, host, (error?: Error) => {
  if (error) {
    const code = (error as NodeJS.ErrnoException).code
    console.error(
      code === 'EADDRINUSE'
        ? `A porta ${port} já está em uso. Encerre a outra instância do TraduGíria antes de iniciar a API.`
        : `Falha ao iniciar a API em ${host}:${port} (${code ?? error.message}).`,
    )
    process.exitCode = 1
    void store.close()
    return
  }

  console.info(`TraduGíria API em http://${host}:${port}`)
  if ((env.ADMIN_PASSWORD ?? '').length < 12)
    console.info('Painel /admin sem senha. Defina ADMIN_PASSWORD (12 caracteres ou mais) no .env.')
  if (models.length) {
    console.info('Modelos habilitados:', models.map((m) => m.id).join(', '))
  } else if (env.AI_ENABLED !== 'true') {
    console.info('IA desativada. Para ativar, defina AI_ENABLED=true no .env da raiz.')
  } else {
    console.warn('Nenhum modelo habilitado. Confira QUALIFIED_MODELS, chaves e tarifas no .env.')
  }

  for (const signal of ['SIGTERM', 'SIGINT'])
    process.once(signal, () => server.close(() => void store.close()))
})
