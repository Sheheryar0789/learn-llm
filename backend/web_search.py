import httpx
import re
import urllib.parse
from typing import List, Dict, Any

def search_web(query: str, max_results: int = 4) -> List[Dict[str, str]]:
    """
    Performs web search using DuckDuckGo HTML / API to supplement external context
    for the Hybrid / Web Augmented RAG mode.
    Returns a list of dicts with 'title', 'snippet', and 'url'.
    """
    clean_query = query.strip()
    if not clean_query:
        return []

    results = []

    # 1. Try DuckDuckGo Lite / HTML Search
    try:
        url = "https://html.duckduckgo.com/html/"
        data = {"q": clean_query, "b": ""}
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
        }
        with httpx.Client(timeout=6.0, follow_redirects=True) as client:
            resp = client.post(url, data=data, headers=headers)
            if resp.status_code == 200:
                html = resp.text
                
                # Extract snippets using regex
                snippets = re.findall(r'<a class="result__snippet[^"]*"[^>]*>(.*?)</a>', html, re.DOTALL)
                titles = re.findall(r'<a class="result__url[^"]*"[^>]*href="([^"]*)"[^>]*>(.*?)</a>', html, re.DOTALL)
                
                # Alternate pattern if the above is empty
                if not snippets:
                    snippets = re.findall(r'<td class="result-snippet"[^>]*>(.*?)</td>', html, re.DOTALL)
                
                for i in range(min(len(snippets), max_results)):
                    raw_snippet = snippets[i]
                    # strip html tags
                    clean_snippet = re.sub(r'<[^>]+>', '', raw_snippet).strip()
                    clean_snippet = clean_snippet.replace('&quot;', '"').replace('&#39;', "'").replace('&amp;', '&')
                    
                    if clean_snippet and len(clean_snippet) > 20:
                        results.append({
                            "title": f"Web Source {i + 1}",
                            "snippet": clean_snippet,
                            "url": "https://duckduckgo.com"
                        })
    except Exception as e:
        print(f"[WebSearch] DuckDuckGo HTML notice: {e}")

    # 2. Fallback to Wikipedia API if few or no results found
    if len(results) < 2:
        try:
            wiki_search_url = f"https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch={urllib.parse.quote(clean_query)}&format=json&utf8=1&srlimit={max_results}"
            with httpx.Client(timeout=5.0) as client:
                resp = client.get(wiki_search_url, headers={"User-Agent": "LearnLLM/2.0 (Academic Study RAG)"})
                if resp.status_code == 200:
                    data = resp.json()
                    search_items = data.get("query", {}).get("search", [])
                    for item in search_items:
                        title = item.get("title", "")
                        raw_snippet = item.get("snippet", "")
                        clean_snippet = re.sub(r'<[^>]+>', '', raw_snippet).strip()
                        clean_snippet = clean_snippet.replace('&quot;', '"').replace('&#39;', "'").replace('&amp;', '&')
                        if clean_snippet:
                            results.append({
                                "title": f"Wikipedia: {title}",
                                "snippet": clean_snippet,
                                "url": f"https://en.wikipedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}"
                            })
        except Exception as e:
            print(f"[WebSearch] Wikipedia fallback notice: {e}")

    return results[:max_results]
