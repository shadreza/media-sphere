import os
import json
import urllib.parse
from http.server import HTTPServer, SimpleHTTPRequestHandler
import re
import mimetypes

MEDIA_DIR = os.environ.get("MEDIA_DIR", "media")
PORT = int(os.environ.get("PORT", "3000"))

class MediaServerHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        parsed_path = urllib.parse.urlparse(self.path)
        
        if parsed_path.path == '/api/media':
            self.handle_api_media(parsed_path.query)
            return
            
        if parsed_path.path.startswith('/api/download/'):
            filename = urllib.parse.unquote(parsed_path.path[len('/api/download/'):])
            self.handle_download(filename)
            return
            
        if parsed_path.path.startswith('/media/'):
            filename = urllib.parse.unquote(parsed_path.path[len('/media/'):])
            self.handle_media_serve(filename)
            return
            
        # Serve static public files
        if parsed_path.path == '/':
            self.path = '/public/index.html'
        elif not parsed_path.path.startswith('/public/'):
            # any other file requested, assume it's in public if not starting with /public/
            self.path = '/public' + self.path
            
        super().do_GET()

    def end_headers(self):
        if self.path.startswith('/public'):
            self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        super().end_headers()

    def handle_api_media(self, query):
        params = urllib.parse.parse_qs(query)
        page = int(params.get('page', ['1'])[0])
        limit = int(params.get('limit', ['20'])[0])
        
        try:
            files = []
            if os.path.exists(MEDIA_DIR):
                for root, dirs, filenames in os.walk(MEDIA_DIR):
                    # Ignore hidden directories
                    dirs[:] = [d for d in dirs if not d.startswith('.')]
                    for f in filenames:
                        if f.startswith('.'):
                            continue
                        
                        p = os.path.join(root, f)
                        rel_path = os.path.relpath(p, MEDIA_DIR)
                        # Normalize path separators for URL safety
                        rel_path = rel_path.replace(os.path.sep, '/')
                        
                        stat = os.stat(p)
                        content_type, _ = mimetypes.guess_type(p)
                        files.append({
                            'name': rel_path,
                            'size': stat.st_size,
                            'mtime': stat.st_mtime,
                            'type': content_type or 'application/octet-stream'
                        })
            
            # Sort by modification time (newest first)
            files.sort(key=lambda x: x['mtime'], reverse=True)
            
            total = len(files)
            start = (page - 1) * limit
            end = start + limit
            paginated = files[start:end]
            
            res = {
                'page': page,
                'limit': limit,
                'total': total,
                'files': paginated
            }
            
            payload = json.dumps(res).encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        except Exception as e:
            self.send_error(500, str(e))

    def handle_download(self, filename):
        file_path = os.path.abspath(os.path.join(MEDIA_DIR, filename))
        if not file_path.startswith(os.path.abspath(MEDIA_DIR)):
            self.send_error(403, "Access Denied")
            return
            
        if not os.path.isfile(file_path):
            self.send_error(404, "File not found")
            return
            
        file_size = os.path.getsize(file_path)
        content_type, _ = mimetypes.guess_type(file_path)
        if not content_type:
            content_type = 'application/octet-stream'
            
        self.send_response(200)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(file_size))
        filename_only = os.path.basename(file_path)
        self.send_header('Content-Disposition', f'attachment; filename="{filename_only}"')
        self.end_headers()
        
        with open(file_path, 'rb') as f:
            try:
                self.copyfile(f, self.wfile)
            except Exception:
                pass

    def handle_media_serve(self, filename):
        file_path = os.path.abspath(os.path.join(MEDIA_DIR, filename))
        if not file_path.startswith(os.path.abspath(MEDIA_DIR)):
            self.send_error(403, "Access Denied")
            return
            
        if not os.path.isfile(file_path):
            self.send_error(404, "File not found")
            return
            
        file_size = os.path.getsize(file_path)
        content_type, _ = mimetypes.guess_type(file_path)
        if not content_type:
            content_type = 'application/octet-stream'
            
        range_header = self.headers.get('Range', None)
        
        try:
            if range_header and range_header.startswith('bytes='):
                match = re.search(r'bytes=(\d+)-(\d*)', range_header)
                if match:
                    start_byte = int(match.group(1))
                    end_str = match.group(2)
                    end_byte = int(end_str) if end_str else file_size - 1
                    
                    if start_byte >= file_size:
                        self.send_error(416, 'Requested Range Not Satisfiable')
                        return
                        
                    content_length = end_byte - start_byte + 1
                    self.send_response(206)
                    self.send_header('Content-Type', content_type)
                    self.send_header('Content-Range', f'bytes {start_byte}-{end_byte}/{file_size}')
                    self.send_header('Content-Length', str(content_length))
                    self.send_header('Accept-Ranges', 'bytes')
                    self.end_headers()
                    
                    with open(file_path, 'rb') as f:
                        f.seek(start_byte)
                        left = content_length
                        while left > 0:
                            chunk_size = min(8192, left)
                            chunk = f.read(chunk_size)
                            if not chunk: break
                            self.wfile.write(chunk)
                            left -= len(chunk)
                    return
            
            # Non-range request
            self.send_response(200)
            self.send_header('Content-Type', content_type)
            self.send_header('Content-Length', str(file_size))
            self.send_header('Accept-Ranges', 'bytes')
            self.end_headers()
            with open(file_path, 'rb') as f:
                self.copyfile(f, self.wfile)
        except (ConnectionAbortedError, BrokenPipeError):
            pass # Client disconnected early, normal during video seeking
        except Exception as e:
            print(f"Error serving media: {e}")

if __name__ == '__main__':
    # Ensure media directory exists
    os.makedirs(MEDIA_DIR, exist_ok=True)
    
    server_address = ('', 3000)
    httpd = HTTPServer(server_address, MediaServerHandler)
    print(f"Server starting on http://localhost:3000... (Media dir: {MEDIA_DIR})")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    httpd.server_close()
    print("Server stopped.")
