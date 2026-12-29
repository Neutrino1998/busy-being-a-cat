# Busy Being a Cat · 小猫在忙

一只黑猫在秋天的小院里过自己的日子。它会追着光点跳上长凳，试探滚到脚边的球，也会挑个地方睡着。

[进入小院](mesh-lab/index.html) · [项目首页与原画](index.html) · [早期动作原型](motion-lab/index.html)

![小院里正要扑球的黑猫](artwork/courtyard.png)

## 试玩和分享

下载或克隆整个项目，用支持 WebGL2 的浏览器打开根目录的 `index.html`。页面可以离线运行。进入小院后，在空地拖动光点，拨一拨球，或者摸摸猫的头。点右上角的全屏按钮可以专心玩。系统开启「减少动态效果」时，点播放开始。

想把小院发给朋友，在仓库根目录运行下面的命令。使用 Node.js 20 验证过，无需安装 npm 依赖。

```sh
npm run build
```

只发送生成的 **`dist/index.html`** 即可。它包含小院、动作预览、设定对照和原理手册。根目录的首页需要配套目录，适合本地开发时使用。

## 继续开发

- [网格实验室](mesh-lab/README.md) 是主版本。这里有小院交互、骨骼蒙皮、三渲二、Blender 源文件和导出步骤。
- [动作实验室](motion-lab/README.md) 保留早期距离场原型。两个实验室共用这里的动作求解、数学函数、部分界面和两张四视图。
- [角色原画](artwork/) 收录分层 SVG 和[姿势总览](artwork/contact-sheet.png)。
- [技术路线](mesh-lab/TECHNIQUE.md) 记录从原画到实时模型的设计过程。[参考资料](mesh-lab/REFERENCES.md) 按建模、骨骼、动作、场景和画风整理。

在根目录运行 `npm test` 做回归测试。改动动作或渲染后，直接刷新实验室页面检查效果。更新分享版时再运行一次 `npm run build`。
