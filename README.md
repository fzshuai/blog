# Fzshuai 的博客

基于 [Hexo](https://hexo.io/) 与 [Butterfly](https://github.com/jerryc127/hexo-theme-butterfly) 的个人博客。文章以 Markdown 书写，推送到 `source` 分支后由 GitHub Actions 自动生成站点并发布到 GitHub Pages。

- 线上地址：<https://fzshuai.github.io/blog/>
- 博客内容分支：`source`，保存文章与配置，不含生成结果。日常提交和推送都用它
- 仓库里另有一个 `main` 分支，是建仓库时自动生成的（只有 LICENSE 和一个简短的 README），目前是默认分支，与博客内容无关

## 目录结构

| 路径 | 用途 |
|---|---|
| `.github/workflows/pages.yml` | 自动发布流程 |
| `_config.yml` | 站点配置：标题、副标题、作者、语言、地址、搜索索引设置 |
| `_config.butterfly.yml` | 主题配置，只写需要覆盖的项；完整的配置项见 `node_modules/hexo-theme-butterfly/_config.yml` |
| `scaffolds/post.md` | 新建文章时使用的文件头模板 |
| `source/_posts/` | 文章（Markdown） |
| `source/about/index.md` | 关于页 |
| `source/tags/index.md` | 标签页（导航栏“标签”的入口） |
| `source/categories/index.md` | 分类页（导航栏“分类”的入口） |
| `source/images/` | 站点用到的图片：首页头图 `home.jpg`、其余页面的头图 `header.svg`、底层背景 `background.svg`、头像 `avatar.png`、网站图标 `favicon.ico`；`covers/` 里是文章封面 |
| `source/js/visitor-stats.js` | 访问统计脚本：向计数服务的数据接口发请求，把访问量填到页面上 |
| `scripts/build_nav_menu.js` | 生成站点时自动生成导航栏的下拉菜单（归档、标签、分类） |
| `tools/check-site.mjs` | 自检脚本，检查生成结果是否完整 |
| `tools/check-site.test.mjs` | 自检脚本的测试 |
| `tools/build_nav_menu.test.mjs` | 导航下拉生成脚本的测试 |
| `tools/visitor-stats.test.mjs` | 访问统计脚本的测试 |
| `package.json`、`package-lock.json` | 依赖与命令 |

## 环境要求

- Git
- Node.js 20.19 或更高版本
- 可选：Hexo 命令行，`npm install -g hexo-cli`。不安装的话，用下文列出的 `npm run ...` 等价命令即可

## 首次获取与恢复

换电脑或文件丢失时，按下面的步骤恢复，文章与配置会和推送时一致：

```bash
git clone -b source git@github.com:fzshuai/blog.git blog
cd blog
npm ci
npm run check      # 生成站点并自检
npm run server     # 本地预览
```

## 日常写作

### 新建文章

```bash
hexo new "文章标题"        # 等价命令：npm run new -- "文章标题"
```

命令会在 `source/_posts/` 下生成 `文章标题.md`，文件头已填好标题和日期。打开它补充分类、标签、摘要，然后书写正文。

### 文章文件头

文件开头两行 `---` 之间是文件头信息：

```markdown
---
title: Markdown 写法示例
date: 2026-12-10 10:00:00
categories: [教程]
tags: [Markdown, Hexo]
description: 显示在首页文章列表里的摘要。
---
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `title` | 是 | 文章标题。标题里含有冒号时，整个标题要用引号包住 |
| `date` | 是 | 发表日期，`hexo new` 会自动填写 |
| `categories` | 否 | 分类，一般填一个 |
| `tags` | 否 | 标签，可以填多个 |
| `description` | 否 | 摘要，显示在首页列表；不填则自动截取正文开头 |
| `cover` | 否 | 封面图，显示在首页卡片的左侧或右侧；不填则使用默认封面 |
| `top_img` | 否 | 文章页顶部的大图；模板里固定填的是站点统一的头图 |
| `comments` | 否 | 写 `comments: false` 可关闭这一篇文章的评论 |
| `updated` | 否 | 更新时间。不写时与发表日期相同；修改过文章、想显示新的更新时间时才需要填 |

### 插入图片

把图片放进 `source/images/` 目录，在文章里这样引用：

```markdown
![图片说明](/images/图片文件名.png)
```

地址不用带 `/blog/` 前缀，生成站点时会自动加上。

### 本地预览

```bash
hexo server        # 等价命令：npm run server
```

然后打开 <http://localhost:4000/blog/>。修改文章后保存，页面会自动刷新。预览时评论和访问量数字不一定准确，以线上为准。

如果改的是主题配置（`_config.butterfly.yml`），样式不一定马上更新：Hexo 会缓存已编译的样式表。按 Ctrl+C 停掉预览，执行 `npm run clean`，再重新启动预览即可。

## 发布

本地预览确认无误后，提交并推送：

```bash
git add -A
git commit -m "新增文章：文章标题"
git push
```

推送完成后，GitHub 会自动生成站点并发布，通常几分钟内生效。**不需要在本机执行部署命令。**

### 查看发布状态

打开仓库的 Actions 页面：<https://github.com/fzshuai/blog/actions>。在左侧选择“发布到 GitHub Pages”这个流程，最新一条记录显示绿色对勾，表示发布成功。（Actions 页面上另有一个每次都会失败的“pages build and deployment”，那是 GitHub 自带的流程，与本博客无关，见“常见问题”。）

### 发布失败时怎么办

1. 在 Actions 页面点开失败的那次运行，展开标红的步骤查看日志。
2. 在本机修改后，先运行 `npm test` 和 `npm run check` 自测。
3. 再次提交并推送。

发布失败期间，线上保持上一次成功发布的版本，读者不受影响。

## 开通评论

评论使用 [utterances](https://utteranc.es)：读者用 GitHub 账号登录后发表评论，评论保存在仓库的 Issues 中，每篇文章对应一个 issue。

首次使用需要为仓库安装 utterances 应用：

1. 打开 <https://github.com/apps/utterances>，点击 Install（已安装过则点击 Configure）。
2. 选择 **Only select repositories**，选中 `blog` 仓库。
3. 点击 Install 完成安装。

之后读者在任意文章的底部都能看到评论区。要关闭某一篇文章的评论，在它的文件头加上 `comments: false`。

关于页、标签页、分类页默认不显示评论区（它们的文件头里写了 `comments: false`）。想让读者在关于页留言，删掉 `source/about/index.md` 文件头里的这一行即可。

## 常见问题

### 启动预览时提示 4000 端口被占用

换一个端口启动：`hexo server -p 4001`。或者在终端查出占用端口的进程后关闭它：

```bash
netstat -ano | findstr 4000
taskkill /f /pid <进程号>
```

### 推送时提示 Permission denied (publickey)

本机还没有配置 GitHub 的 SSH 密钥。先确认 `ssh -T git@github.com` 能看到问候语；看不到的话，把本机的 SSH 公钥（如 `~/.ssh/id_rsa.pub`）内容添加到 GitHub 的 Settings → SSH and GPG keys。

### 推送被拒绝，提示 GH013 或 Repository rule violations

推送的内容里被 GitHub 检测到疑似密钥（令牌、私钥等）。按错误信息里给出的链接查看是哪个文件，把密钥从文件和提交历史中去掉后再推送。

### 打开线上地址是 404

依次检查：

1. 仓库的 Settings → Pages 中，**Build and deployment → Source** 是否为 **GitHub Actions**，不是就改过来。
2. Actions 页面最近一次发布是否成功。
3. 刚发布完的几分钟内可能有延迟，稍后刷新。

### 自动发布失败

常见原因：

- 文章文件头写错：两行 `---` 之间的内容格式有误（例如标题里的冒号没有用引号包住），日志会指出出错的文件。
- 配置文件写错：`_config.yml` 或 `_config.butterfly.yml` 中同一个键出现了两次。
- 自检未通过：日志中会逐条列出失败项，按提示修正。

### 部署失败，提示 Branch "source" is not allowed to deploy to github-pages

GitHub 的 `github-pages` 环境默认只允许默认分支部署。处理办法：

1. 打开仓库的 Settings → Environments，点开 **github-pages**。
2. 找到 **Deployment branches and tags**，点击 **Add deployment branch or tag rule**，填入 `source` 并保存。
3. 到 Actions 页面点开失败的运行，点击 **Re-run all jobs**。

### 本地生成报错，不知道是哪篇文章

Hexo 的报错信息里会带文件路径。也可以运行 `npm run check` 查看具体的失败项。

### 想换首页头图、头像或站点图标

外观由三张图决定，图都在 `source/images/` 目录里，相关的设置在 `_config.butterfly.yml`：

- 顶部的大图：`index_img`（首页）和 `default_top_img`（其余页面）。首页目前是 `home.jpg`（一张 1920×1080 的图片），其余页面目前是自制的矢量图 `header.svg`（文章页在文件头的 `top_img` 里固定引用它）。想换成自己的照片，把图片放进 `source/images/`，再把对应的一项改成 `/images/文件名.jpg`；两项都删掉就是主题默认的纯色背景
- 页面底层的背景：`background`，目前是自制的几何图案 `background.svg`；删掉这一项就是纯白
- 头像：`avatar.img`，目前指向 `source/images/avatar.png`。换头像时把新图片放进 `source/images/`（建议用正方形），再改这一项的地址。注意 `img` 必须写在 `avatar` 下面
- 站点图标（浏览器标签页上的小图）：`favicon`，目前是 `source/images/favicon.ico`，由头像图片生成；`apple_touch_icon` 是苹果设备添加到主屏幕时用的图标，直接用头像图片

改完主题配置后，线上要重新提交、推送才会生效；本机预览需要先清缓存（见“本地预览”一节）。

### 怎么给文章换封面

把图片放进 `source/images/covers/`（或 `source/images/`），在文章文件头写上 `cover: /images/covers/文件名.svg`。不写 `cover` 的文章会使用默认封面，它的地址在 `_config.butterfly.yml` 的 `cover.default_cover` 里。

### 首页标题下面那行不断变化的文字怎么改

那是首页的动态文案，在 `_config.butterfly.yml` 的 `subtitle.sub` 里，一行一句，用打字机效果打乱顺序循环播放。想增删句子，直接编辑这个列表。

### 导航栏的下拉菜单是怎么来的

生成站点时，`scripts/build_nav_menu.js` 会根据文章自动生成：归档按年份列出，标签和分类按文章数从多到少列出，每项后面跟着文章数。新增文章、标签或分类后不需要改任何配置，下拉会自动更新。

### 改了主题配置后页面没变化

Hexo 会缓存已编译的样式表，改了 `_config.butterfly.yml` 之后不一定马上生效：

1. 按 Ctrl+C 停掉本地预览。
2. 执行 `npm run clean` 清缓存。
3. 重新执行 `npm run server`，并刷新浏览器。

线上要重新提交、推送才会生效。另外，已访问过的浏览器会把样式表缓存 10 分钟，想马上看到新效果按 Ctrl+F5 强制刷新。

主题还有大量可以调整的地方（配色、侧栏卡片、代码高亮、暗色模式等），全部可调项见 `node_modules/hexo-theme-butterfly/_config.yml`，里面有逐项说明；要修改哪一项，把它复制到 `_config.butterfly.yml` 里再改。

### 访问量数字不显示或数值异常

访问量（本站访客数、本站总浏览量、文章的浏览量）来自第三方免费计数服务 VerCount，不需要注册。页面上的数字由 `source/js/visitor-stats.js` 向它的数据接口请求得到。

- 数字显示为横线：说明接口超过 15 秒没有返回或出了错。这是对方服务的波动，稍后会自动恢复，不影响页面其他内容。
- 数字比预期小或被重置：免费服务不保证计数长期保留，它只用于页面展示。
- 这个脚本会留下一个本地 Cookie（一年有效），只用来区分新访客和老访客。

### Actions 页面里有一个红色的“pages build and deployment”

那是 GitHub 自带的构建流程（用 Jekyll），不是本博客使用的发布流程。它从建仓库起就会在每次推送后运行，并且一定失败，因为本博客用的是 Hexo，Jekyll 找不到主题。它不影响网站。

本博客使用的是名为“发布到 GitHub Pages”的流程，看它的结果即可。想让那个红叉不再出现：打开仓库的 Settings → Pages，把 **Build and deployment → Source** 设为 **GitHub Actions**。

### 评论区不显示

- 确认已按“开通评论”一节为仓库安装 utterances 应用。
- 评论区在页面滚动到底部时才加载，需要网络能访问 `utteranc.es` 和 `github.com`。
- 本地预览时可能无法登录评论，以线上为准。

## 自检

```bash
npm run check
```

这条命令会先清缓存、再生成站点，然后检查：必需的页面是否齐全、每篇文章是否有对应页面并进入搜索索引、全部页面里的站内链接是否有效、图片地址是否指向图片文件、评论与访问量标记是否在位、首页是否显示了文章的摘要与封面、头像是否是有效的图片、页面里有没有残留主题自带的示例内容、脚本与样式是否由站点自身提供、依赖地址是否来自公共源。文章正文里的内容不参与“示例内容”和“外部资源”两项检查。发布流程在发布前也会执行同样的检查。

自检脚本、导航下拉生成脚本和访问统计脚本各有自己的单元测试：

```bash
npm test
```

发布流程在自检之前会先执行这些单元测试，测试不通过就不会发布。
