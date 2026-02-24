#!/bin/bash
# analyze-doc.sh — Analyze AI API documentation and extract structured information
# Usage: ./analyze-doc.sh <url> [--output json|markdown]
# Output: Structured JSON with API info

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
WORKSPACE="${WORKSPACE:-$(cd "$SCRIPT_DIR/.." && pwd)}"

OUTPUT_FORMAT="${2:-json}"

if [[ -z "$1" ]]; then
    echo "Usage: $0 <url> [--output json|markdown]" >&2
    exit 1
fi

URL="$1"

echo "Fetching documentation from: $URL" >&2
echo "This may take a moment..." >&2

CONTENT=$(curl -sL -A "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36" \
    --max-time 30 \
    --connect-timeout 10 \
    "$URL" 2>/dev/null || echo "ERROR: Failed to fetch URL")

if [[ "$CONTENT" == "ERROR: Failed to fetch URL" ]]; then
    echo '{"error": "Failed to fetch URL", "url": "'"$URL"'"}'
    exit 1
fi

HTML_CONTENT=$(echo "$CONTENT" | head -c 50000)

DOMAIN=$(echo "$URL" | sed -E 's|https?://([^/]+).*|\1|')
TITLE=$(echo "$CONTENT" | grep -oP '(?<=<title>)[^<]+' | head -1 || echo "")

API_ENDPOINTS=$(echo "$CONTENT" | grep -oP 'https?://[^"\'<>\s]+/api[^"\'<>\s]*' | sort -u | head -20 || echo "")
ENDPOINTS_ARRAY=$(echo "$API_ENDPOINTS" | jq -R . | jq -s .)

MODEL_PATTERNS=$(echo "$CONTENT" | grep -oP '(?i)(gpt-[0-9.]+|claude-[0-9.]+|gemini-[0-9.]+|llama-[0-9.]+|mistral-[a-z0-9.-]+|deepseek-[a-z0-9.-]+|qwen-[a-z0-9.-]+|moonshot-[a-z0-9-]+|abab-[0-9.]+|GLM-[0-9.]+|ERNIE-[0-9.]+|spark-[0-9.]+|unitree-[a-z0-9-]+|yolov[0-9]+|stable-diffusion-[a-z0-9-]+|sdxl|dall-e|mj|v[0-9]|embedding-[a-z0-9-]+|text-embedding|vision|turbo|preview|instruct)' 2>/dev/null | sort -u || echo "")
MODELS_ARRAY=$(echo "$MODEL_PATTERNS" | jq -R . | jq -s . 2>/dev/null || echo "[]")

PRICE_PATTERNS=$(echo "$CONTENT" | grep -oP '\$([0-9.,]+/[Mm]illion|[0-9.,]+/1K|per (1M|1K|thousand|million)|[0-9.]+\s*(美元|元|¥|\$)\s*/(千|万|百万|1K|1M|tokens?))' | head -20 || echo "")
PRICE_CONTEXT=$(echo "$CONTENT" | grep -i -P '(price|pricing|cost|fee|token|¥|元|美元|cents?)' | head -30 || echo "")

AUTH_PATTERNS=$(echo "$CONTENT" | grep -oP '(?i)(api-?key|apikey|secret|Authorization|Bearer|token|sk-|sk1-|sk2-|sk3-|sk4-|AKIA[0-9A-Z]{16})' | sort -u | head -10 || echo "")
AUTH_ARRAY=$(echo "$AUTH_PATTERNS" | jq -R . | jq -s . 2>/dev/null || echo "[]")

SDK_INFO=$(echo "$CONTENT" | grep -oP '(?i)(python|javascript|typescript|go|java|ruby|c#|csharp|rust|php|sdk|SDK)' | sort -u | head -10 || echo "")
SDK_ARRAY=$(echo "$SDK_INFO" | jq -R . | jq -s . 2>/dev/null || echo "[]")

DOC_SECTIONS=$(echo "$CONTENT" | grep -oP '(?i)<h[1-6][^>]*>.*?</h[1-6]>' | sed 's/<[^>]*>//g' | head -20 || echo "")
SECTIONS_ARRAY=$(echo "$DOC_SECTIONS" | jq -R . | jq -s . 2>/dev/null || echo "[]")

if [[ "$OUTPUT_FORMAT" == "markdown" ]]; then
    cat << EOF
# API Documentation Analysis: $DOMAIN

## Basic Info
- **URL**: $URL
- **Domain**: $DOMAIN
- **Title**: $TITLE

## API Endpoints Found
$(echo "$API_ENDPOINTS" | sed 's/^/- /')

## Models Mentioned
$(echo "$MODEL_PATTERNS" | sed 's/^/- /')

## Pricing Information
$(echo "$PRICE_PATTERNS" | sed 's/^/- /')

## Authentication Patterns
$(echo "$AUTH_PATTERNS" | sed 's/^/- /')

## SDKs/Languages
$(echo "$SDK_INFO" | sed 's/^/- /')

## Documentation Sections
$(echo "$DOC_SECTIONS" | sed 's/^/- /')
EOF
else
    cat << EOF
{
  "url": "$URL",
  "domain": "$DOMAIN",
  "title": "$TITLE",
  "apiEndpoints": $ENDPOINTS_ARRAY,
  "models": $MODELS_ARRAY,
  "pricing": {
    "patterns": $(echo "$PRICE_PATTERNS" | jq -R . | jq -s . 2>/dev/null || echo "[]"),
    "context": $(echo "$PRICE_CONTEXT" | jq -Rs . | jq -r . 2>/dev/null || echo "\"\"")
  },
  "authentication": $AUTH_ARRAY,
  "sdks": $SDK_ARRAY,
  "documentationSections": $SECTIONS_ARRAY,
  "rawContent": $(echo "$HTML_CONTENT" | jq -Rs . | jq -r . 2>/dev/null || echo "\"\"")
}
EOF
fi
