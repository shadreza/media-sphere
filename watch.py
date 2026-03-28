import os
import sys
import time
import subprocess

def get_mtimes():
    # Watch server.py for changes
    if os.path.exists('server.py'):
        return os.stat('server.py').st_mtime
    return 0

def main():
    print("Starting watchdog for server.py...", flush=True)
    last_mtime = get_mtimes()
    
    # Start the actual server
    process = subprocess.Popen([sys.executable, 'server.py'])

    try:
        while True:
            time.sleep(1)
            current_mtime = get_mtimes()
            
            if current_mtime != last_mtime:
                print("\n[Watchdog] Change detected in server.py, restarting process...", flush=True)
                process.terminate()
                try:
                    process.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()
                
                # Restart
                process = subprocess.Popen([sys.executable, 'server.py'])
                last_mtime = current_mtime
                
            # If process crashed/died, restart it
            elif process.poll() is not None:
                print("\n[Watchdog] Server process died, restarting...", flush=True)
                process = subprocess.Popen([sys.executable, 'server.py'])
                
    except KeyboardInterrupt:
        print("\n[Watchdog] Shutting down...", flush=True)
        process.terminate()
        process.wait()

if __name__ == "__main__":
    main()
