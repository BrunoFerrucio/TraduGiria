import { readFile, writeFile } from 'node:fs/promises'
const url = 'https://servicodados.ibge.gov.br/api/v1/localidades/municipios'
const raw = process.argv[2]
  ? JSON.parse(await readFile(process.argv[2], 'utf8'))
  : await fetch(url).then((r) => r.json())
const cities = raw
  .map((c) => [c.id, c.nome, c['regiao-imediata']['regiao-intermediaria'].UF.sigla])
  .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
if (
  cities.length < 5570 ||
  new Set(cities.map((c) => c[0])).size !== cities.length ||
  new Set(cities.map((c) => c[2])).size !== 27
)
  throw Error('Catálogo incompleto')
await writeFile('packages/contracts/src/cities.json', JSON.stringify(cities) + '\n')
console.log(cities.length, 'localidades')
