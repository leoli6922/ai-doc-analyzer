#!/usr/bin/env node

/**
 * AI Doc Analyzer - 分析AI网站API文档 (浏览器版本)
 * 用法: node analyze.js <url>
 */

const { chromium } = require('playwright');

const AI_KEYWORDS = ['api', 'sdk', 'authentication', 'pricing', '价格', 'models'];
const API_DOC_KEYWORDS = ['docs', 'api-reference', 'api-docs', 'authentication'];
const PRICING_KEYWORDS = ['pricing', '价格', 'cost', 'fee', 'token'];

async function fetchWithBrowser(url) {
  console.log('🌐 启动浏览器...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });
  const page = await context.newPage();
  
  try {
    console.log(`📥 加载页面: ${url}`);
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
    
    // 等待页面加载完成
    await page.waitForTimeout(3000);
    
    // 获取页面内容
    const html = await page.content();
    const title = await page.title();
    
    // 提取所有链接
    const links = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('a[href]'))
        .map(a => a.href)
        .filter(h => h.startsWith('http'));
    });
    
    // 查找相关页面
    const relevantLinks = links.filter(link => 
      API_DOC_KEYWORDS.some(kw => link.toLowerCase().includes(kw)) ||
      PRICING_KEYWORDS.some(kw => link.toLowerCase().includes(kw))
    ).slice(0, 10);
    
    // 检查页面内容
    const content = html.toLowerCase();
    const analysis = {
      title: title,
      api_docs_found: content.includes('api') || content.includes('sdk'),
      pricing_found: PRICING_KEYWORDS.some(kw => content.includes(kw)),
      auth_found: content.includes('authentication') || content.includes('api key') || 
                  content.includes('authorization') || content.includes('token'),
      has_models: content.includes('model') && content.includes('list'),
      relevant_links: relevantLinks
    };
    
    await browser.close();
    
    return { html, analysis, relevantLinks, title };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

function extractInfo(text, title) {
  const result = {
    site_name: title.split('|')[0].trim(),
    api_docs_found: false,
    pricing_found: false,
    auth_found: false,
    models_info: '',
    endpoints: [],
    authentication: '',
    pricing: '',
    recommendations: []
  };
  
  const lower = text.toLowerCase();
  
  // 检查API文档
  if (lower.includes('api') || lower.includes('sdk')) {
    result.api_docs_found = true;
    result.recommendations.push('✅ 找到API相关文档');
  }
  
  // 检查定价
  if (PRICING_KEYWORDS.some(kw => lower.includes(kw))) {
    result.pricing_found = true;
    result.recommendations.push('💰 找到定价信息');
  }
  
  // 检查认证
  if (lower.includes('api key') || lower.includes('bearer') || 
      lower.includes('authentication') || lower.includes('token')) {
    result.auth_found = true;
    result.recommendations.push('🔐 找到认证方式说明');
  }
  
  // 检查模型列表
  if (lower.includes('model') && lower.includes('list')) {
    result.recommendations.push('🤖 找到模型列表');
  }
  
  return result;
}

async function analyzeSite(url) {
  console.log(`\n🔍 开始分析: ${url}\n`);
  
  try {
    const { html, analysis, relevantLinks, title } = await fetchWithBrowser(url);
    
    console.log(`📄 页面标题: ${title}`);
    console.log(`🔗 相关链接: ${relevantLinks.length} 个`);
    
    // 分析主页面
    const info = extractInfo(html, title);
    info.target_url = url;
    info.analysis_date = new Date().toISOString();
    
    // 如果有相关链接，分析API文档页
    if (relevantLinks.length > 0) {
      console.log('\n📑 深入分析API文档页面...');
      try {
        const apiDocUrl = relevantLinks[0];
        const { html: apiHtml, title: apiTitle } = await fetchWithBrowser(apiDocUrl);
        const apiInfo = extractInfo(apiHtml, apiTitle);
        
        info.api_docs_url = apiDocUrl;
        info.api_docs_title = apiTitle;
        
        // 合并信息
        if (apiInfo.api_docs_found && !info.api_docs_found) info.api_docs_found = true;
        if (apiInfo.pricing_found && !info.pricing_found) info.pricing_found = true;
        if (apiInfo.auth_found && !info.auth_found) info.auth_found = true;
        
      } catch (e) {
        console.log(`   ⚠️ 分析API文档页失败: ${e.message}`);
      }
    }
    
    console.log('\n' + '='.repeat(50));
    console.log('📊 分析结果:');
    console.log('='.repeat(50));
    console.log(JSON.stringify(info, null, 2));
    
    return info;
    
  } catch (error) {
    console.error('❌ 分析失败:', error.message);
    return { error: error.message };
  }
}

// 主程序
const args = process.argv.slice(2);
if (args.length === 0) {
  console.log('用法: node analyze-browser.js <url>');
  console.log('示例: node analyze-browser.js https://platform.openai.com');
  process.exit(1);
}

let targetUrl = args[0];
if (!targetUrl.startsWith('http')) {
  targetUrl = 'https://' + targetUrl;
}

analyzeSite(targetUrl);
