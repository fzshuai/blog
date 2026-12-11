---
title: Markdown 写法示例
date: 2026-12-10 10:00:00
categories: [教程]
tags: [Markdown, Hexo]
description: 用一篇文章演示标题、列表、表格、代码块等常用写法，可作为写新文章时的参照。
cover: /images/covers/markdown.svg
top_img: /images/header.svg
---
这是一篇示例文章，用来演示博客里常用的 Markdown 写法。写新文章时可以照着这篇的文件头和正文来写。

## 文件头

每篇文章开头两行 `---` 之间是文件头，用来记录标题、日期、分类、标签和摘要：

- `title`：文章标题，必填
- `date`：发表日期，必填
- `categories`：分类，一般填一个
- `tags`：标签，可以填多个
- `description`：摘要，显示在首页的文章列表里；不填则自动截取正文开头
- `cover`：封面图，显示在首页卡片的左侧或右侧；不填则使用默认封面
- `top_img`：文章页顶部的大图；这里固定用站点统一的头图

## 常用排版

### 列表

有序列表：

1. 新建文章
2. 书写正文
3. 本地预览
4. 推送发布

无序列表：

- 标题用 `#`、`##`、`###` 表示层级
- 行内代码用反引号包起来，例如 `npm run server`
- 链接写成 `[文字](地址)`

### 表格

| 命令 | 作用 |
|---|---|
| `hexo new "标题"` | 新建一篇文章 |
| `hexo server` | 启动本地预览 |
| `git push` | 推送后自动发布 |

### 代码块

代码块用三个反引号包起来，并标明语言以获得高亮：

```javascript
function greet(name) {
  console.log(`你好，${name}`);
}

greet('Fzshuai');
```

### 引用

> 好记性不如烂笔头。

### 链接

[Hexo 官方文档](https://hexo.io/zh-cn/docs/)

## 写完之后

1. 运行 `hexo server`，打开 `http://localhost:4000/blog/` 查看效果
2. 确认无误后提交并推送到 `source` 分支，GitHub 会自动发布

更多操作说明见项目根目录的 `README.md`。
