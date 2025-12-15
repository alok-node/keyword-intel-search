const searchBtn = document.getElementById('searchBtn');
const keywordInput = document.getElementById('keywordInput');
const resultsContainer = document.getElementById('resultsContainer');
const statusMessage = document.getElementById('statusMessage');
const loader = document.querySelector('.loader');
const btnText = searchBtn.querySelector('span');

// Event Listeners
searchBtn.addEventListener('click', performSearch);
keywordInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') performSearch();
});

async function performSearch() {
    const keyword = keywordInput.value.trim();
    if (!keyword) return;

    // UI Loading State
    setLoading(true);
    resultsContainer.innerHTML = ''; // Clear previous results

    try {
        const response = await fetch('/api/search', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ keyword })
        });

        const data = await response.json();

        if (data.success) {
            renderResults(data.data);
            setLoading(false, `Analysis complete. Found ${data.data.length} sources.`);
        } else {
            throw new Error(data.error || 'Unknown error occurred');
        }
    } catch (error) {
        console.error(error);
        setLoading(false);
        resultsContainer.innerHTML = `
            <div class="result-card" style="text-align: center; color: #ef4444;">
                <h3 class="card-title">Search Failed</h3>
                <p>Could not retrieve data at this time. Please try again.</p>
                <p style="font-size: 0.8rem; margin-top: 0.5rem; opacity: 0.7;">${error.message}</p>
            </div>
        `;
    }
}

function setLoading(isLoading, message = '') {
    if (isLoading) {
        searchBtn.disabled = true;
        loader.classList.remove('hidden');
        btnText.textContent = 'Analyzing...';
        statusMessage.classList.remove('hidden');
        statusMessage.querySelector('span').textContent = 'Scanning global networks using automated browsers...';
    } else {
        searchBtn.disabled = false;
        loader.classList.add('hidden');
        btnText.textContent = 'Analyze';
        if (message) {
            statusMessage.querySelector('span').textContent = message;
        } else {
            statusMessage.classList.add('hidden');
        }
    }
}

function renderResults(results) {
    if (results.length === 0) {
        resultsContainer.innerHTML = '<p style="text-align:center; color: var(--text-secondary);">No significant data found for this entity.</p>';
        return;
    }

    results.forEach((result, index) => {
        const card = document.createElement('div');
        card.className = 'result-card';
        card.style.animation = `fadeInUp 0.5s ease forwards ${index * 0.1}s`;
        card.style.opacity = '0'; // For animation

        // Handle details safey
        const details = result.details || {};
        const metaDesc = details.metaDescription ? `<div class="detail-item"><strong>Meta Description</strong><p>${details.metaDescription}</p></div>` : '';
        const h1 = details.h1 ? `<div class="detail-item"><strong>Primary Heading</strong><p>${details.h1}</p></div>` : '';
        const summary = details.summary ? `<div class="detail-item" style="grid-column: 1/-1;"><strong>Content Overview</strong><p>${details.summary}</p></div>` : '';

        // Keywords badge generation
        let keywordsHtml = '';
        if (details.metaKeywords) {
            const keys = details.metaKeywords.split(',').slice(0, 5);
            keywordsHtml = `<div class="detail-item" style="grid-column: 1/-1; margin-bottom: 1rem;"><strong>Detected Keywords</strong><div style="margin-top: 0.5rem;">${keys.map(k => `<span class="badge">${k.trim()}</span>`).join('')}</div></div>`;
        }

        card.innerHTML = `
            <div class="card-header">
                <div class="card-link"><i class="fa-solid fa-link"></i> ${new URL(result.link).hostname}</div>
                <h3 class="card-title"><a href="${result.link}" target="_blank">${result.title}</a></h3>
            </div>
            <p class="card-snippet">${result.snippet}</p>
            
            <div class="details-grid">
                ${keywordsHtml}
                ${metaDesc}
                ${h1}
                ${summary}
            </div>
        `;

        resultsContainer.appendChild(card);
    });
}

// Add keyframes dynamically for fade in
const styleSheet = document.createElement("style");
styleSheet.innerText = `
@keyframes fadeInUp {
    from { opacity: 0; transform: translateY(20px); }
    to { opacity: 1; transform: translateY(0); }
}`;
document.head.appendChild(styleSheet);
