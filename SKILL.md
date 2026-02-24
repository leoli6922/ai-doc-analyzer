---
name: ai-doc-analyzer
description: AI网站API文档分析器 - 自动抓取并分析AI服务的API文档，提取注册地址、调用方式、模型列表、定价等关键信息
metadata:
  openclaw:
    emoji: 🔍
    requires:
      bins: ["curl", "jq"]
---

# AI Doc Analyzer

自动分析 AI 网站的 API 文档，提取关键信息。

## 功能

- 🌐 自动抓取 AI 服务官网
- 📋 提取 API 注册地址
- 🔧 提取调用方式和示例
- 💰 提取定价信息
- 🤖 提取可用模型列表
- 📦 输出结构化 JSON

## 使用方法

```bash
# 分析单个网站
node scripts/analyze.js https://openai.com/api

# 批量分析
node scripts/batch.js urls.txt
```

## 输出格式

```json
{
  "site_name": "OpenAI",
  "api_docs_url": "https://platform.openai.com/docs",
  "registration_url": "https://platform.openai.com/signup",
  "api_base_url": "https://api.openai.com/v1",
  "authentication": "API Key (Bearer token)",
  "models": ["gpt-4", "gpt-3.5-turbo"],
  "pricing": {...},
  "rate_limits": "...",
  "sdk_available": ["Python", "Node.js", "Go"]
}
```
