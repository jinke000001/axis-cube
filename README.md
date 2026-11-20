# AXIS · CFOP 指法演示器

首页是灵巧手魔方竞速首秀。按「开始探索」进入双栏教学：左侧机械展台，右侧分步动作。选择情形、核对拿法，再慢放、逐步观察或循环动作组。

**当前生产是 2026-11-15 手动发布的竞速首秀（axis-u13-r1），不是 U9。** 公式库开放 119 个情形和 121 段白色无极手演示。个人复原支持拍照、导入六面照片或手动填色，照片只在本机处理。同一浏览器会话里再打开首页会直接进入教学（默认 F2L 01）；「竞速首秀」会重新播放片头。

[打开 AXIS](https://axis-cube-jinke.netlify.app/) · [还原我的魔方](https://axis-cube-jinke.netlify.app/solve) · [版本与验收记录](RELEASES.md) · [生产身份](release/axis-production-identity.json)

![AXIS 魔方指法演示器功能与使用说明图](assets/readme/axis-usage-guide.png)

## 使用方式

- GAN 原表 119 个情形、121 条主/替代公式，保留原始编号、括号分组、重复动作、半圈方向与手指颜色。当前开放全部 121 段演示。
- 桌面是展台与步骤两栏。公式从「选择公式」打开，手机同样用抽屉。步骤列表滚动不影响展台的位置、大小或视角。
- 控制包括播放/暂停、上一步/下一步、教学原速与竞速、0.35×／0.6×／1×／2×、动作组循环、视角、X-RAY 与手部透视。切换公式停在起始握姿，不自动播放。
- 情形图、拿法、原表公式与完成检查始终可读。三维或动作资源加载失败时禁用演示，避免在新公式标题下播放旧动作。

原表蓝字为左食指、红字为右拇指、橙字为无名指。原表没有明确的左右手、支撑与接力步骤，由教学编排补全并在动作记录中区别标注。机械手是教学可视化，不代表实体机器人的执行能力。

在「还原我的魔方」中，按前、右、后、左、上、下录入六面。核对每面颜色，必要时改单格，再生成复原演示。照片在浏览器内处理，旧链接可继续定位原表情形。

## 本地运行

安装依赖、构建当前竞速首秀网页并预览。Netlify 配置使用 Node.js 24。2026-11-20 用 Node.js 22.23.4 重建 `65d9c4a`，产物与线上运行文件逐字节一致。

```sh
npm ci
npm run build
npm run preview
```

[本地展台](http://127.0.0.1:3421/) · [本地个人复原](http://127.0.0.1:3421/solve)

要查看仍在线上的 U9 回退，打开 [U9 固定地址](https://6af3ed7a8b9473f03eb957d0--axis-cube-jinke.netlify.app/)。不要用本分支的 `build.mjs --version axis-u9-r1` 覆盖正式域名：源码锁对不上，而且生产构建会拒绝把 U8、U9、U10 发到当前身份之上。在 `main`（`a03d44c`）的干净目录里仍可按旧说明重建 U9，输出留在 `output/axis-netlify-u9-release-r1`，只作为对照。

公式深链接示例为 `/library/cfop/gan-f2l-40`。PLL 01 和 PLL 02 的替代式使用 `?variant=1`。

## 验证与目录

```sh
npm exec -- vitest run src/wuji-solve-u9-r1/flow.test.ts
```

- `src/wuji-exhibition-u9-r1/` 提供当前竞速首秀、双栏展台和手机录入布局，`src/wuji-solve-u9-r1/` 管理合法局面、动作生成及失败后的重试。展台沿用 U8 的公式与 C114 的动作。目录名仍带 u9，运行中的版本是 axis-u13-r1。
- `src/wuji-samples/` 和 `art/wuji-teaching/` 包含握姿、指尖侧拨、动作编排和校准数据。
- `public/models/wuji-teaching/` 包含网页使用的白色机械手 GLB、模型说明和许可。
- `src/core/`、`src/wuji-solve-v1/` 和 `vendor/` 提供照片识别、魔方状态与 CFOP 求解。
- `release/axis-u9-r1-sources.json` 与 U8 对应的输入清单分别固定两版构建与产物身份。

## 部署

`netlify.toml` 使用 Node.js 24。构建命令是 `npm run build`，发布目录是 `dist`。生产、预览和分支构建都会再跑 `scripts/wuji-release/refuse-older-publish.mjs --site dist --production`。候选站点若是 U8、U9、U10 或没有竞速首秀标记，命令失败，不会盖过当前生产身份。正式域名的回退地址仍保留在各自的 Netlify permalink 上。

`scripts/wuji-release/build.mjs` 仍只重建已冻结的 U8、U9、U10，供对照。一旦 `NETLIFY=true` 且 `CONTEXT=production`，它会直接拒绝这些旧版本。

不要把 `main` 上的 U9 构建发布到 https://axis-cube-jinke.netlify.app/ 。身份、部署号和回退地址见 [release/axis-production-identity.json](release/axis-production-identity.json) 与 [版本与验收记录](RELEASES.md)。

## 来源与许可

模型、求解器与测试照片的来源、固定版本、修改说明和许可见 [THIRD_PARTY.md](THIRD_PARTY.md)，原始许可随对应目录保留。项目原创代码目前未指定开源许可证；公开可见不等同于授予额外使用许可。
