# AXIS 双臂魔方

AXIS 双臂魔方是一个在浏览器里观看双手机械臂还原三阶魔方的演示站。访客可以看首页正在播放的还原过程，也可以打开公式库，用慢放和逐步看 119 个情形、121 段指法演示，或进入「还原我的魔方」。线上地址是 https://axis-cube-jinke.netlify.app/ 。

这个地址现在打开的是 2026-11-15 发布的 U13 竞速首秀，对应分支 `feat/axis-u13-load-speed` 的提交 `65d9c4a`。该页标题仍是「AXIS · CFOP 指法演示」。下面两张图来自本分支：竖屏里机械手和魔方更大，标题写成「AXIS 双臂魔方」。

| 首页（本分支画面） | 公式库（本分支画面） |
| --- | --- |
| ![AXIS 双臂魔方首页，双手机械臂托着魔方](assets/readme/home-keyframe.png) | ![AXIS 双臂魔方公式库，指法演示停在教学原速](assets/readme/library-keyframe.png) |

GitHub 默认分支 `main` 是更早的 U9 检查点，停在提交 `a03d44c`（2026-11-11）。标签 `axis-u9-r1` 指向其中的 `8baede9`。线上首秀的 `65d9c4a` 在 `a03d44c` 之后。本分支从该首秀继续改了竖屏构图和访客可见的名字；线上站点仍是 2026-11-15 发布的那一版。

## 访客可以做什么

首页播放一段双手机械臂的完整复原演示，也可以换成两段 PLL 单公式。画面上的计时属于这段演示播放，不代表比赛成绩。

公式库收有 119 个情形（F2L 41、OLL 57、PLL 21）和 121 段演示，其中包含两条替代式。可以暂停，按上一步、下一步查看，教学速度里可以选择慢放 0.6×。切换公式后停在起始握姿。情形、拿法和公式在画面下方可以对照着看。三维或动作资源加载失败时，演示会停用，避免在新标题下播放上一段动作。

公式旁的颜色表示指法：蓝是左食指，红是右拇指，橙是无名指。机械手用来看清接触和换握，不代表实体机器人的执行能力。

「还原我的魔方」可以从首页进入，也可以直接打开 https://axis-cube-jinke.netlify.app/solve 。按前、右、后、左、上、下录入六面，拍摄或导入照片后逐格核对颜色，再观看机械手演示复原。照片在浏览器内处理。

## 本地运行

本分支的访客页面用仓库根目录的 Vite 构建，入口是 `index.html` 和 `src/main.tsx`。`netlify.toml` 把 Node.js 定为 24。

安装依赖并打开开发服务器：

```sh
npm ci
npm run dev
```

开发服务器在 http://127.0.0.1:3421/ 。公式库和「还原我的魔方」在同一站点里切换，个人复原也可以直接打开 `/solve`。

生成当前页面的静态文件：

```sh
npm run build
npm run preview
```

`npm run build` 执行 `tsc -b && vite build`，产物在 `dist/`。`npm run preview` 使用同一端口 3421。

`scripts/wuji-release/build.mjs` 只接受 `axis-u8-r1`、`axis-u9-r1` 和 `axis-u10-r1`。它按 `release/` 里的输入清单核对源码哈希，对不上就停止。这些清单描述更早的检查点。在本分支上，U9 清单引用的 `art/wuji-teaching/left-side-flick-calibration.json` 已经不在该路径，同名文件位于 `art/wuji-teaching/compact/`。因此这条旧命令不能构建现在的访客页面。`netlify.toml` 里的构建命令仍是 `node scripts/wuji-release/build.mjs --version axis-u9-r1`，发布目录仍是 `output/axis-netlify-u9-release-r1/site`。那是 U9 冻结产物的配置。

公式深链接写在路径里，例如 `/library/cfop/gan-f2l-40`。PLL 01 和 PLL 02 的替代式加上 `?variant=1`。

运行已有测试：

```sh
npm test
```

`src/learning/cfop-library.test.ts` 核对 119 个情形，`src/demonstrator/catalog.test.ts` 核对 121 段公式，`src/wuji-solve-u9-r1/flow.test.ts` 覆盖个人复原流程。

## 目录

- `src/wuji-exhibition-u9-r1/` 是当前展台、首页首秀和手机录入界面。目录名仍带 U9，本分支的页面也在这里。
- `src/wuji-solve-u9-r1/` 管理合法局面、动作生成和失败后的重试。
- `src/wuji-samples/` 与 `art/wuji-teaching/` 放握姿、指尖侧拨、动作编排和校准数据。本分支的部分校准在 `art/wuji-teaching/compact/`。
- `public/models/wuji-teaching/` 是网页使用的白色机械手 GLB、模型说明和许可。
- `src/core/`、`src/wuji-solve-v1/` 和 `vendor/` 提供照片识别、魔方状态和 CFOP 求解。
- `release/axis-u8-r1-sources.json`、`release/axis-u9-r1-sources.json`、`release/axis-u10-r1-sources.json` 固定的是这三版冻结构建的输入。
- `assets/readme/axis-usage-guide.png` 是 U9 检查点留下的说明图，画的是当时的展台。上面两张图才是本分支的首页和公式库。

## 版本记录

[RELEASES.md](RELEASES.md) 记录 2026-11-11 的 U8 与 U9，包括当时的部署编号和验收范围。线上现在的 U13 首秀在那份记录之后，对应关系见本文开头。

## 来源与许可

模型、求解器和测试照片的来源、固定版本、修改说明和许可见 [THIRD_PARTY.md](THIRD_PARTY.md)。机械手模型的 MIT 许可声明保留在该文件和 `public/models/wuji-teaching/LICENSE.txt`。公式表的出处也写在那里。项目原创代码目前未指定开源许可证，仓库里不另加 LICENSE 文件。公开可见不等于授予额外使用许可。
