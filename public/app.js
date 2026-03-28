document.addEventListener('DOMContentLoaded', () => {
    // State
    let currentPage = 1;
    const limit = 10;
    let totalItems = 0;
    let isLoading = false;
    let mediaFiles = [];
    let currentFilter = 'all';
    let currentSortBy = 'date';
    let currentSortDir = 'desc';

    // DOM Elements
    const mediaGrid = document.getElementById('media-grid');
    const loadingSpinner = document.getElementById('loading-spinner');
    const totalCountText = document.getElementById('total-count');
    
    // Pagination Elements
    const prevBtn = document.getElementById('prev-btn');
    const nextBtn = document.getElementById('next-btn');
    const pageInfo = document.getElementById('page-info');
    const currentPageLabel = document.getElementById('current-page-label');
    const totalPagesLabel = document.getElementById('total-pages-label');

    // Filter & Sort Elements
    const filterBtns = document.querySelectorAll('.filter-btn');
    const sortBySelect = document.getElementById('sort-by');
    const sortDirSelect = document.getElementById('sort-dir');
    
    // Modal Elements
    const modal = document.getElementById('preview-modal');
    const modalBody = document.getElementById('modal-body');
    const modalTitle = document.getElementById('modal-title');
    const modalDownload = document.getElementById('modal-download');
    const closeModalBtn = document.getElementById('close-modal');

    // Initialize
    fetchMedia(currentPage);

    // Event Listeners
    prevBtn.addEventListener('click', () => {
        if (!isLoading && currentPage > 1) {
            currentPage--;
            fetchMedia(currentPage);
        }
    });

    nextBtn.addEventListener('click', () => {
        const totalPages = Math.ceil(totalItems / limit);
        if (!isLoading && currentPage < totalPages) {
            currentPage++;
            fetchMedia(currentPage);
        }
    });

    filterBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            filterBtns.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            currentFilter = e.target.dataset.filter;
            currentPage = 1;
            fetchMedia(currentPage);
        });
    });

    sortBySelect.addEventListener('change', (e) => {
        currentSortBy = e.target.value;
        currentPage = 1;
        fetchMedia(currentPage);
    });

    sortDirSelect.addEventListener('change', (e) => {
        currentSortDir = e.target.value;
        currentPage = 1;
        fetchMedia(currentPage);
    });

    closeModalBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
        if (e.target.classList.contains('modal-backdrop')) {
            closeModal();
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
            closeModal();
        }
    });

    // API Functions
    async function fetchMedia(page) {
        isLoading = true;
        
        prevBtn.classList.add('hidden');
        nextBtn.classList.add('hidden');
        pageInfo.classList.add('hidden');
        loadingSpinner.classList.remove('hidden');
        mediaGrid.innerHTML = ''; // Clear existing items

        try {
            const url = `/api/media?page=${page}&limit=${limit}&filter=${currentFilter}&sort_by=${currentSortBy}&sort_dir=${currentSortDir}`;
            const response = await fetch(url);
            if (!response.ok) throw new Error('Failed to fetch media');
            
            const data = await response.json();
            totalItems = data.total;
            totalCountText.textContent = `${totalItems} items`;
            
            mediaFiles = data.files; // Replace state
            
            if (mediaFiles.length > 0) {
                renderMedia(mediaFiles);
            } else {
                mediaGrid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; color: var(--text-secondary); padding: 3rem;">No files found matching the current filters.</div>';
            }

            // Update Pagination display
            const totalPages = Math.ceil(totalItems / limit) || 1;
            currentPageLabel.textContent = currentPage;
            totalPagesLabel.textContent = totalPages;
            
            if (totalItems > 0) {
                pageInfo.classList.remove('hidden');
                if (currentPage > 1) prevBtn.classList.remove('hidden');
                if (currentPage < totalPages) nextBtn.classList.remove('hidden');
            }
        } catch (error) {
            console.error('Error fetching media:', error);
            mediaGrid.innerHTML = '<div style="grid-column: 1/-1; text-align: center; color: var(--text-secondary); padding: 3rem;">Error loading media.</div>';
        } finally {
            isLoading = false;
            loadingSpinner.classList.add('hidden');
        }
    }

    // Render Functions
    function renderMedia(files) {
        files.forEach(file => {
            const card = document.createElement('div');
            card.className = 'media-card';
            
            const isVideo = file.type.startsWith('video');
            const isImage = file.type.startsWith('image');
            const mediaUrl = `/media/${encodeURIComponent(file.name)}`;
            const downloadUrl = `/api/download/${encodeURIComponent(file.name)}`;
            
            const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
            
            let thumbnailHtml = '';
            let playOverlay = '';
            const thumbUrl = `/api/thumb/${encodeURIComponent(file.name)}`;
            
            if (isImage) {
                thumbnailHtml = `<img src="${thumbUrl}" alt="${file.name}" loading="lazy" onerror="this.src='${mediaUrl}'; this.onerror=null;">`;
            } else if (isVideo) {
                thumbnailHtml = `<img src="${thumbUrl}" alt="${file.name}" loading="lazy" onerror="this.outerHTML='<video src=\\'${mediaUrl}#t=1\\' preload=\\'metadata\\'></video>';">`;
                playOverlay = `<div class="play-overlay">
                    <svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" color="white"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                </div>`;
            } else {
                // Fallback icon for other files
                thumbnailHtml = `<svg viewBox="0 0 24 24" width="64" height="64" stroke="currentColor" stroke-width="1.5" fill="none" class="media-icon"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><polyline points="13 2 13 9 20 9"></polyline></svg>`;
            }

            card.innerHTML = `
                <div class="media-thumbnail">
                    ${thumbnailHtml}
                    ${playOverlay}
                </div>
                <div class="media-info">
                    <div class="media-title" title="${file.name}">${file.name}</div>
                    <div class="media-meta">
                        <span class="media-type">${file.type.split('/')[0] || 'file'}</span>
                        <span class="media-size">${sizeMB} MB</span>
                    </div>
                </div>
                <div class="media-actions">
                    <a href="${downloadUrl}" class="action-btn" download title="Download" onclick="event.stopPropagation()">
                        <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                    </a>
                </div>
            `;

            card.addEventListener('click', () => openPreview(file));
            mediaGrid.appendChild(card);
        });
    }

    // Modal Functions
    function openPreview(file) {
        const mediaUrl = `/media/${encodeURIComponent(file.name)}`;
        const downloadUrl = `/api/download/${encodeURIComponent(file.name)}`;
        const isVideo = file.type.startsWith('video');
        const isImage = file.type.startsWith('image');
        const isAudio = file.type.startsWith('audio');
        
        modalTitle.textContent = file.name;
        modalDownload.href = downloadUrl;
        
        let contentHtml = '';
        
        if (isImage) {
            contentHtml = `<img src="${mediaUrl}" alt="${file.name}">`;
        } else if (isVideo) {
            contentHtml = `<video src="${mediaUrl}" controls autoplay></video>`;
        } else if (isAudio) {
            contentHtml = `<audio src="${mediaUrl}" controls autoplay></audio>`;
        } else {
            contentHtml = `
                <div class="unsupported-media">
                    <svg viewBox="0 0 24 24" width="64" height="64" stroke="currentColor" stroke-width="1.5" fill="none"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path><polyline points="13 2 13 9 20 9"></polyline></svg>
                    <p>Preview not available for this file type.</p>
                    <a href="${downloadUrl}" class="btn primary-btn" download>Download File</a>
                </div>
            `;
        }
        
        modalBody.innerHTML = contentHtml;
        modal.classList.remove('hidden');
        document.body.style.overflow = 'hidden'; // Prevent background scrolling
    }

    function closeModal() {
        modal.classList.add('hidden');
        document.body.style.overflow = '';
        
        // Stop any playing media
        const video = modalBody.querySelector('video');
        const audio = modalBody.querySelector('audio');
        if (video) video.pause();
        if (audio) audio.pause();
        
        modalBody.innerHTML = ''; // Clear content
    }
});
