import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve, dirname } from 'node:path'
import vm from 'node:vm'
import ts from 'typescript'

export function load(file, mocks = {}) {
  const path = resolve(file)
  const source = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
  const module = { exports: {} }
  const require = (id) => Object.hasOwn(mocks, id) ? mocks[id]
    : id.startsWith('.') ? load(resolve(dirname(path), id + '.ts'), mocks) : createRequire(import.meta.url)(id)
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: path })(require, module, module.exports)
  return module.exports
}
