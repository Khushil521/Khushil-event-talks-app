import os
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, render_template, jsonify, request
from html.parser import HTMLParser

app = Flask(__name__)

# XML feed URL
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_DURATION = 300  # Cache for 5 minutes (300 seconds)

# A class to strip HTML tags for plain text (useful for tweeting)
class MLStripper(HTMLParser):
    def __init__(self):
        super().__init__()
        self.reset()
        self.fed = []
    def handle_data(self, d):
        self.fed.append(d)
    def get_data(self):
        return ''.join(self.fed)

def strip_tags(html_content):
    s = MLStripper()
    s.feed(html_content)
    return s.get_data()

def parse_xml_feed(xml_data):
    """Parses BigQuery release notes Atom feed XML data."""
    try:
        root = ET.fromstring(xml_data)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = root.findall('atom:entry', ns)
        parsed_updates = []
        
        # We assign an index to each update to uniquely identify it
        global_index = 0
        
        for entry in entries:
            # Parse standard elements
            title_el = entry.find('atom:title', ns)
            date_str = title_el.text if title_el is not None else "Unknown Date"
            
            id_el = entry.find('atom:id', ns)
            entry_id = id_el.text if id_el is not None else str(global_index)
            
            updated_el = entry.find('atom:updated', ns)
            updated_str = updated_el.text if updated_el is not None else ""
            
            link_el = entry.find('atom:link[@rel="alternate"]', ns)
            if link_el is None:
                link_el = entry.find('atom:link', ns)
            alternate_url = link_el.attrib.get('href', '') if link_el is not None else ""
            
            content_el = entry.find('atom:content', ns)
            html_content = content_el.text if content_el is not None else ""
            
            # Split the HTML content by <h3> headers to get individual updates
            # BigQuery release notes typically structure daily updates under headers like <h3>Feature</h3>
            parts = re.split(r'(<h3>.*?</h3>)', html_content)
            
            current_type = "General"
            for part in parts:
                part = part.strip()
                if not part:
                    continue
                
                if part.startswith('<h3>') and part.endswith('</h3>'):
                    current_type = part.replace('<h3>', '').replace('</h3>', '').strip()
                else:
                    # Strip tags to get plain text for Twitter share preview
                    raw_text = strip_tags(part)
                    # Clean up multiple whitespaces
                    raw_text = re.sub(r'\s+', ' ', raw_text).strip()
                    
                    parsed_updates.append({
                        "id": f"up_{global_index}",
                        "entry_id": entry_id,
                        "date": date_str,
                        "updated": updated_str,
                        "type": current_type,
                        "content_html": part,
                        "content_text": raw_text,
                        "link": alternate_url
                    })
                    global_index += 1
                    
        return parsed_updates
        
    except Exception as e:
        print(f"Error parsing XML: {e}")
        return []

def get_release_notes(force_refresh=False):
    """Fetches and caches the release notes."""
    current_time = time.time()
    
    if not force_refresh and cache["data"] is not None and (current_time - cache["last_fetched"] < CACHE_DURATION):
        return cache["data"], False  # Returned from cache
        
    try:
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) BigQueryReleaseNotesTracker/1.0'}
        )
        with urllib.request.urlopen(req, timeout=15) as response:
            xml_data = response.read()
            
        updates = parse_xml_feed(xml_data)
        if updates:
            cache["data"] = updates
            cache["last_fetched"] = current_time
            return updates, True  # Freshly fetched
        else:
            # Fallback to cache if request parse fails
            if cache["data"] is not None:
                return cache["data"], False
            return [], False
            
    except Exception as e:
        print(f"Error fetching release notes: {e}")
        # Return cache as fallback if available
        if cache["data"] is not None:
            return cache["data"], False
        return [], False

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def api_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    updates, is_fresh = get_release_notes(force_refresh)
    
    return jsonify({
        "success": True,
        "count": len(updates),
        "source": "live" if is_fresh else "cache",
        "last_fetched": time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(cache["last_fetched"])),
        "updates": updates
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)
