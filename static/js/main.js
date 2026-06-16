document.addEventListener('DOMContentLoaded', () => {
    // App State
    let allUpdates = [];
    let filteredUpdates = [];
    let selectedUpdate = null;
    let activeCategory = 'all';
    let searchQuery = '';

    // DOM Elements
    const btnRefresh = document.getElementById('btn-refresh');
    const refreshSvg = document.getElementById('refresh-svg');
    const sourceBadge = document.getElementById('source-badge');
    const lastFetchedText = document.getElementById('last-fetched-text');
    
    // Stats elements
    const valTotalUpdates = document.getElementById('val-total-updates');
    const valFeatures = document.getElementById('val-features');
    const valIssues = document.getElementById('val-issues');
    const valChanged = document.getElementById('val-changed');
    
    // Search & Filter elements
    const searchInput = document.getElementById('search-input');
    const searchClearBtn = document.getElementById('search-clear-btn');
    const categoryChips = document.querySelectorAll('#category-filters .chip');
    
    // State wrappers
    const updatesGrid = document.getElementById('updates-grid');
    const loadingState = document.getElementById('loading-state');
    const errorState = document.getElementById('error-state');
    const errorMessage = document.getElementById('error-message');
    const emptyState = document.getElementById('empty-state');
    const btnRetry = document.getElementById('btn-retry');
    const btnResetFilters = document.getElementById('btn-reset-filters');
    
    // Drawer elements
    const shareDrawer = document.getElementById('share-drawer');
    const btnCloseDrawer = document.getElementById('btn-close-drawer');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const tweetSourceLabel = document.getElementById('tweet-source-label');
    const charCount = document.getElementById('char-count');
    const btnCopyTweet = document.getElementById('btn-copy-tweet');
    const btnSubmitTweet = document.getElementById('btn-submit-tweet');

    // Fetch releases from API
    async function fetchReleases(forceRefresh = false) {
        setLoading(true);
        try {
            const url = `/api/releases${forceRefresh ? '?refresh=true' : ''}`;
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Server returned status ${response.status}`);
            }
            
            const data = await response.json();
            if (data.success) {
                allUpdates = data.updates;
                updateStats(data.updates);
                updateMetadata(data.source, data.last_fetched);
                applyFilters();
            } else {
                showError("API error occurred while fetching updates.");
            }
        } catch (error) {
            console.error("Fetch error:", error);
            showError(`Unable to retrieve release notes: ${error.message}`);
        } finally {
            setLoading(false);
        }
    }

    // Set UI Loading State
    function setLoading(isLoading) {
        if (isLoading) {
            btnRefresh.disabled = true;
            refreshSvg.classList.add('spinning');
            updatesGrid.innerHTML = '';
            
            // Render 6 skeleton cards
            for (let i = 0; i < 6; i++) {
                const skeleton = document.createElement('div');
                skeleton.className = 'skeleton-card';
                updatesGrid.appendChild(skeleton);
            }
            
            loadingState.style.display = 'flex';
            errorState.style.display = 'none';
            emptyState.style.display = 'none';
        } else {
            btnRefresh.disabled = false;
            refreshSvg.classList.remove('spinning');
            loadingState.style.display = 'none';
        }
    }

    // Show Error State
    function showError(msg) {
        updatesGrid.innerHTML = '';
        errorMessage.textContent = msg;
        errorState.style.display = 'flex';
        loadingState.style.display = 'none';
        emptyState.style.display = 'none';
        
        // Reset stats values on error
        valTotalUpdates.textContent = '-';
        valFeatures.textContent = '-';
        valIssues.textContent = '-';
        valChanged.textContent = '-';
    }

    // Update Dashboard Metrics
    function updateStats(updates) {
        const total = updates.length;
        const features = updates.filter(u => u.type.toLowerCase() === 'feature').length;
        const issues = updates.filter(u => u.type.toLowerCase() === 'issue').length;
        const changedAndFixes = updates.filter(u => 
            u.type.toLowerCase() === 'changed' || 
            u.type.toLowerCase() === 'resolved' ||
            u.type.toLowerCase() === 'deprecated'
        ).length;
        
        // Animate count values
        animateCount(valTotalUpdates, total);
        animateCount(valFeatures, features);
        animateCount(valIssues, issues);
        animateCount(valChanged, changedAndFixes);
    }

    // Animating number numbers nicely
    function animateCount(element, target) {
        let current = 0;
        const duration = 500; // ms
        const stepTime = Math.max(Math.floor(duration / (target || 1)), 15);
        
        if (target === 0) {
            element.textContent = '0';
            return;
        }

        const timer = setInterval(() => {
            current += Math.ceil(target / 20);
            if (current >= target) {
                element.textContent = target;
                clearInterval(timer);
            } else {
                element.textContent = current;
            }
        }, stepTime);
    }

    // Update feed status badges
    function updateMetadata(source, lastFetched) {
        // Toggle badge class
        if (source === 'live') {
            sourceBadge.className = 'badge badge-live';
            sourceBadge.textContent = 'Live';
        } else {
            sourceBadge.className = 'badge badge-cache';
            sourceBadge.textContent = 'Cache';
        }
        
        // Format timestamp
        lastFetchedText.textContent = `Last updated: ${lastFetched}`;
    }

    // Filter updates local search + category chip
    function applyFilters() {
        filteredUpdates = allUpdates.filter(update => {
            // Category check
            const matchesCategory = activeCategory === 'all' || 
                update.type.toLowerCase() === activeCategory.toLowerCase();
            
            // Search text check
            const query = searchQuery.toLowerCase().trim();
            const matchesSearch = !query || 
                update.content_text.toLowerCase().includes(query) ||
                update.type.toLowerCase().includes(query) ||
                update.date.toLowerCase().includes(query);
                
            return matchesCategory && matchesSearch;
        });
        
        renderUpdatesGrid();
    }

    // Render cards to grid
    function renderUpdatesGrid() {
        updatesGrid.innerHTML = '';
        
        if (filteredUpdates.length === 0) {
            emptyState.style.display = 'flex';
            return;
        }
        
        emptyState.style.display = 'none';
        
        filteredUpdates.forEach(update => {
            const card = document.createElement('article');
            const isSelected = selectedUpdate && selectedUpdate.id === update.id;
            card.className = `card${isSelected ? ' selected' : ''}`;
            card.id = update.id;
            card.setAttribute('aria-selected', isSelected);
            
            const badgeClass = `badge-${update.type.toLowerCase()}`;
            
            card.innerHTML = `
                <div class="card-header">
                    <span class="card-type-badge ${badgeClass}">${update.type}</span>
                    <div class="card-select-checkbox" title="Select this update to share">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                    </div>
                </div>
                <div class="card-body">
                    ${update.content_html}
                </div>
                <div class="card-footer">
                    <span class="card-date">${update.date}</span>
                    <div class="card-actions">
                        <button class="btn-icon-share btn-quick-tweet" title="Tweet about this update" aria-label="Tweet this update">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                            </svg>
                        </button>
                    </div>
                </div>
            `;
            
            // Click to select/deselect card
            card.addEventListener('click', (e) => {
                // Avoid triggers if clicking an external link inside the body
                if (e.target.tagName === 'A' || e.target.closest('a')) {
                    return;
                }
                
                // If clicked quick-tweet button
                const isQuickTweetBtn = e.target.closest('.btn-quick-tweet');
                
                toggleSelectUpdate(update);
                
                if (isQuickTweetBtn) {
                    // Make sure drawer is open
                    openDrawer();
                }
            });
            
            updatesGrid.appendChild(card);
        });
    }

    // Toggle selected update
    function toggleSelectUpdate(update) {
        if (selectedUpdate && selectedUpdate.id === update.id) {
            // Deselect
            selectedUpdate = null;
            closeDrawer();
        } else {
            // Select new update
            selectedUpdate = update;
            openDrawer();
        }
        
        // Re-render grid to update active card states
        // Use minor DOM manipulation instead of rebuilding the grid for performance
        const cards = updatesGrid.querySelectorAll('.card');
        cards.forEach(card => {
            if (selectedUpdate && card.id === selectedUpdate.id) {
                card.classList.add('selected');
                card.setAttribute('aria-selected', 'true');
            } else {
                card.classList.remove('selected');
                card.setAttribute('aria-selected', 'false');
            }
        });
    }

    // Open Drawer & Draft Tweet
    function openDrawer() {
        if (!selectedUpdate) return;
        
        // Show tweet source label
        tweetSourceLabel.textContent = `BigQuery Update: ${selectedUpdate.date}`;
        
        // Formulate a beautiful tweet draft that fits the character limit
        const prefix = `📢 [BigQuery - ${selectedUpdate.date}] `;
        
        // Build base link with an anchor tag to the actual date page if possible
        const baseLink = selectedUpdate.link || "https://docs.cloud.google.com/bigquery/docs/release-notes";
        
        // Twitter treats links as 23 characters regardless of actual link length
        const linkLength = 23;
        const prefixLength = prefix.length;
        const spacerLength = 2; // Spaces and newlines between parts
        
        // Available space for the core text content
        const maxTextLength = 280 - prefixLength - linkLength - spacerLength;
        
        let bodyText = selectedUpdate.content_text;
        
        // Truncate text if it exceeds available space
        if (bodyText.length > maxTextLength) {
            bodyText = bodyText.substring(0, maxTextLength - 3) + '...';
        }
        
        // Construct the full tweet
        const fullTweet = `${prefix}${bodyText}\n\n${baseLink}`;
        
        // Load into textarea
        tweetTextarea.value = fullTweet;
        
        // Trigger character check
        updateCharCounter();
        
        shareDrawer.classList.add('open');
    }

    // Close Drawer
    function closeDrawer() {
        shareDrawer.classList.remove('open');
        if (selectedUpdate) {
            const cardEl = document.getElementById(selectedUpdate.id);
            if (cardEl) {
                cardEl.classList.remove('selected');
                cardEl.setAttribute('aria-selected', 'false');
            }
            selectedUpdate = null;
        }
    }

    // Update Tweet character counter
    function updateCharCounter() {
        const text = tweetTextarea.value;
        
        // Twitter URL shortener character weight rule (handles https URLs)
        // We replace any URL in the tweet draft with a dummy 23 char link to get the correct count
        const urlRegex = /https?:\/\/[^\s]+/g;
        const processedText = text.replace(urlRegex, 'x'.repeat(23));
        
        const length = processedText.length;
        charCount.textContent = length;
        
        // Color adjustments based on length
        charCount.className = 'char-count';
        if (length > 280) {
            charCount.classList.add('danger');
            btnSubmitTweet.disabled = true;
        } else if (length > 250) {
            charCount.classList.add('warning');
            btnSubmitTweet.disabled = false;
        } else {
            btnSubmitTweet.disabled = false;
        }
    }

    // Create Toast Message Alert
    function showToast(message) {
        const toast = document.createElement('div');
        toast.className = 'toast-msg';
        toast.textContent = message;
        document.body.appendChild(toast);
        
        // Trigger layout then show
        setTimeout(() => toast.classList.add('show'), 10);
        
        // Hide and remove
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 2500);
    }

    // Copy tweet to clipboard
    function copyTweet() {
        tweetTextarea.select();
        tweetTextarea.setSelectionRange(0, 99999); // Mobile compatibility
        
        try {
            navigator.clipboard.writeText(tweetTextarea.value);
            showToast("Tweet copied to clipboard!");
        } catch (err) {
            // Fallback
            document.execCommand('copy');
            showToast("Tweet copied to clipboard!");
        }
    }

    // Submit tweet via Twitter web intent
    function submitTweet() {
        const tweetContent = tweetTextarea.value;
        const encodedText = encodeURIComponent(tweetContent);
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
        window.open(twitterIntentUrl, '_blank', 'noopener,noreferrer');
    }

    // Event Listeners
    
    // Refresh Button Click
    btnRefresh.addEventListener('click', () => {
        fetchReleases(true);
    });
    
    // Drawer handlers
    btnCloseDrawer.addEventListener('click', closeDrawer);
    tweetTextarea.addEventListener('input', updateCharCounter);
    btnCopyTweet.addEventListener('click', copyTweet);
    btnSubmitTweet.addEventListener('click', submitTweet);
    
    // Search input handlers
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        if (searchQuery.length > 0) {
            searchClearBtn.style.display = 'block';
        } else {
            searchClearBtn.style.display = 'none';
        }
        applyFilters();
    });
    
    searchClearBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.style.display = 'none';
        applyFilters();
        searchInput.focus();
    });

    // Category chips handlers
    categoryChips.forEach(chip => {
        chip.addEventListener('click', () => {
            categoryChips.forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            
            activeCategory = chip.dataset.type;
            applyFilters();
        });
    });

    // Retry connection button
    btnRetry.addEventListener('click', () => {
        fetchReleases(false);
    });

    // Reset filters button
    btnResetFilters.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        searchClearBtn.style.display = 'none';
        
        categoryChips.forEach(c => c.classList.remove('active'));
        document.querySelector('#category-filters .chip[data-type="all"]').classList.add('active');
        activeCategory = 'all';
        
        applyFilters();
    });

    // Initial Load
    fetchReleases(false);
});
