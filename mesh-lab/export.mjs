// 单页分享版只带运行时资源。入口文件决定资源路径和脚本执行顺序。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = path => readFileSync(new URL(path, import.meta.url))
const scripts = []
const page = read('index.html').toString()
  .replace(/<(a|span) data-local\b[^>]*>.*?<\/\1>/gs, '')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,
    (_, path) => '<style>\n' + read(path) + '\n</style>')
  .replace(/<script defer src="([^"]+)"><\/script>/g, (_, path) => {
    scripts.push('<script>\n' + read(path) + '\n</script>')
    return ''
  })
  .replace(/(src|data-sheet)="([^"]+\.(png|webp))"/g,
    (_, attr, path, type) => attr + '="data:image/' + type + ';base64,' + read(path).toString('base64') + '"')
  // 内联脚本不支持 defer，等页面元素就绪后再按原顺序执行。
  .replace('</body>', () => scripts.join('\n') + '\n</body>')

const folder = new URL('../../../../tmp/mascot-review/share/', import.meta.url)
mkdirSync(folder, { recursive: true })
const file = new URL('index.html', folder)
writeFileSync(file, page)
console.log(fileURLToPath(file))
