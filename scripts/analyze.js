#!/usr/bin/env node

/**
 * AI Doc Analyzer - 分析AI网站API文档
 * 用法: node analyze.js <url>
 */

const https = require('https');
const http = require('http');
const { URL } = require('url');
const fs = require('fs');
const path = require('path');

// 常见AI服务关键词
const AI_KEYWORDS = [
  'openai', 'anthropic', 'google', 'microsoft', 'azure', 'aws', 
  'bedrock', 'claude', 'gpt', 'gemini', 'bard', 'mistral',
  'cohere', 'meta', 'llama', 'ai21', 'j2', 'stability',
  'midjourney', 'runway', 'pika', 'luma', 'kling', 'kuaishou',
  '字节', '豆包', '火山引擎', '讯飞', '百度', '阿里', '通义', '千问',
  'minimax', '智谱', 'chatglm', 'kimi', ' moonshot'
];

// 常见定价关键词
const PRICING_KEYWORDS = ['pricing', '价格', '收费', 'cost', 'fee', 'token'];

// 常见API关键词
const API_KEYWORDS = ['api', 'sdk', 'authentication', 'authorization', 'api-key', 'api_key'];

async function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    
    const options = {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9,zh-CN;q=0.8,zh;q=0.7'
      },
      timeout: 30000
    };
    
    protocol.get(url, options, (res) => {
      // 处理重定向
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        resolve(fetchUrl(res.headers.location));
        return;
      }
      
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

function extractUrls(html, baseUrl) {
  const urlRegex = /href=["']([^"']+)["']/g;
  const urls = [];
  let match;
  
  while ((match = urlRegex.exec(html)) !== null) {
    let href = match[1];
    if (href.startsWith('/')) {
      const base = new URL(baseUrl);
      href = `${base.protocol}//${base.host}${href}`;
    }
    if (href.startsWith('http')) {
      urls.push(href);
    }
  }
  
  return urls;
}

function findRelevantUrls(urls, baseUrl) {
  const base = new URL(baseUrl);
  const host = base.host.toLowerCase();
  
  return urls.filter(url => {
    const urlLower = url.toLowerCase();
    return API_KEYWORDS.some(kw => urlLower.includes(kw)) ||
           PRICING_KEYWORDS.some(kw => urlLower.includes(kw)) ||
           urlLower.includes('docs') ||
           urlLower.includes('api');
  }).slice(0, 10);
}

function analyzeContent(html, url) {
  const result = {
    url: url,
    has_api_docs: false,
    has_pricing: false,
    has_auth: false,
    api_keywords_found: [],
    pricing_info: '',
    auth_info: ''
  };
  
  const htmlLower = html.toLowerCase();
  
  // 检查API文档
  if (htmlLower.includes('api') || htmlLower.includes('sdk')) {
    result.has_api_docs = true;
    API_KEYWORDS.forEach(kw => {
      if (htmlLower.includes(kw)) result.api_keywords_found.push(kw);
    });
  }
  
  // 检查定价
  if (htmlLower.includes('price') || htmlLower.includes('价格') || 
      htmlLower.includes('pricing') || htmlLower.includes('收费')) {
    result.has_pricing = true;
  }
  
  // 检查认证方式
  if (htmlLower.includes('api key') || htmlLower.includes('apikey') ||
      htmlLower.includes('bearer') || htmlLower.includes('token') ||
      htmlLower.includes('认证') || htmlLower.includes('authorization')) {
    result.has_auth = true;
  }
  
  return result;
}

async function analyzeSite(targetUrl) {
  console.log(`🔍 分析网站: ${targetUrl}`);
  
  try {
    // 确保URL格式正确
    if (!targetUrl.startsWith('http')) {
      targetUrl = 'https://' + targetUrl;
    }
    
    // 获取主页面
    console.log('📥 获取主页面...');
    const mainHtml = await fetchUrl(targetUrl);
    
    // 提取相关链接
    console.log('🔗 提取相关链接...');
    const urls = extractUrls(mainHtml, targetUrl);
    const relevantUrls = findRelevantUrls(urls, targetUrl);
    
    console.log(`   找到 ${relevantUrls.length} 个相关页面`);
    
    // 分析主页面
    const mainAnalysis = analyzeContent(mainHtml, targetUrl);
    
    // 获取API文档页面
    let apiDocAnalysis = null;
    for (const url of relevantUrls.slice(0, 3)) {
      try {
        console.log(`📄 分析: ${url}`);
        const html = await fetchUrl(url);
        apiDocAnalysis = analyzeContent(html, url);
        if (apiDocAnalysis.has_api_docs) break;
      } catch (e) {
        console.log(`   ⚠️ 获取失败: ${e.message}`);
      }
    }
    
    // 输出结果
    const result = {
      target_url: targetUrl,
      analysis_date: new Date().toISOString(),
      api_docs_found: mainAnalysis.has_api_docs || (apiDocAnalysis?.has_api_docs || false),
      pricing_found: mainAnalysis.has_pricing || (apiDocAnalysis?.has_pricing || false),
      auth_found: mainAnalysis.has_auth || (apiDocAnalysis?.has_auth || false),
      relevant_pages: relevantUrls.length,
      keywords_found: [...new Set([...mainAnalysis.api_keywords_found, ...(apiDocAnalysis?.api_keywords_found || [])])],
      recommendation: mainAnalysis.has_api_docs ? '✅ 看起来有API服务' : '⚠️ 可能需要进一步检查'
    };
    
    console.log('\n📊 分析结果:');
    console.log(JSON.stringify(result, null, 2));
    
    return result;
    
  } catch (error) {
    console.error('❌ 分析失败:', error.message);
    return { error: error.message };
  }
}

// 主程序
const args = process.argv.slice(2);
if (args.length === 0) {
  console.log('用法: node analyze.js <url>');
  console.log('示例: node analyze.js https://openai.com');
  process.exit(1);
}

analyzeSite(args[0]);
