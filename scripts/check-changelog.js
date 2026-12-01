import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const packageJsonPath = path.join(__dirname, '../package.json');
const changelogPath = path.join(__dirname, '../src/data/changelog.json');

try {
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  const currentVersion = packageJson.version;

  if (!fs.existsSync(changelogPath)) {
    console.error(`\x1b[31m[Erro de Build] changelog.json não encontrado!\x1b[0m\nCrie o arquivo em src/data/changelog.json com a versão ${currentVersion}.`);
    process.exit(1);
  }

  const changelog = JSON.parse(fs.readFileSync(changelogPath, 'utf8'));
  
  const versionExists = changelog.versions.some(v => v.version === currentVersion);

  if (!versionExists) {
    console.error(`\x1b[31m[Erro de Build - Guardrail de Changelog]\x1b[0m`);
    console.error(`A versão atual do package.json (\x1b[33m${currentVersion}\x1b[0m) não foi encontrada no \x1b[33msrc/data/changelog.json\x1b[0m.`);
    console.error(`\x1b[32mRegra:\x1b[0m Sempre que alterar o código, modifique o changelog documentando a versão atual, ou atualize a versão e adicione um novo bloco.`);
    process.exit(1);
  }
  
  console.log(`\x1b[32m[Changelog Check]\x1b[0m Versão ${currentVersion} validada no changelog.`);
} catch (err) {
  console.error('\x1b[31mErro ao verificar o changelog:\x1b[0m', err.message);
  process.exit(1);
}
