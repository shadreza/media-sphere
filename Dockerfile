FROM python:3.11-slim

WORKDIR /app

# Install ffmpeg for video thumbnails
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*

# Install python dependencies from requirements.txt
COPY requirements.txt /app/
RUN pip install --no-cache-dir -r requirements.txt

# Copy the server script, watchdog, and frontend files
COPY server.py watch.py /app/
COPY public /app/public/

# Ensure media directory exists
RUN mkdir -p /app/media

# Expose port 3000 for the app
EXPOSE 3000

# Run the python watchdog server
CMD ["python", "-u", "watch.py"]
