import puppeteer, { Browser, Page, ElementHandle } from 'puppeteer';
import * as cheerio from 'cheerio';

interface PageDetails {
    metaDescription?: string;
    metaKeywords?: string;
    h1?: string;
    summary?: string;
    error?: string;
}

interface SearchResult {
    title: string;
    link: string;
    snippet: string;
    details: PageDetails | null;
}

class SearchService {
    async searchAndGatherDetails(keyword: string): Promise<SearchResult[]> {
        // Use a more stealthy launch configuration
        const browser: Browser = await puppeteer.launch({
            headless: true,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-blink-features=AutomationControlled',
                '--window-size=1920,1080',
                '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                '--ignore-certificate-errors'
            ]
        });

        try {
            const page: Page = await browser.newPage();

            // Set extra headers to look like a real browser
            await page.setExtraHTTPHeaders({
                'Accept-Language': 'en-US,en;q=0.9',
            });

            // Set viewport
            await page.setViewport({ width: 1920, height: 1080 });

            console.log(`Searching Google for: ${keyword}`);

            // Navigate to Google
            await page.goto(`https://www.google.com/search?q=${encodeURIComponent(keyword)}&hl=en`, {
                waitUntil: 'networkidle2',
                timeout: 30000
            });

            // Handle "Before you continue to Google" Consent Page
            try {
                // Look for common consent buttons (vary by region)
                const buttons = await page.$$('button, div[role="button"]');
                for (const btn of buttons) {
                    const text = await page.evaluate((el: any) => el.innerText.toLowerCase(), btn);
                    if (text.includes('accept all') || text.includes('i agree')) {
                        console.log('Found consent button. Clicking...');
                        await btn.click();
                        await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 10000 }).catch(() => { });
                        break;
                    }
                }
            } catch (e) {
                // Ignore consent errors
            }

            // Check if we hit a captcha
            const pageTitle = await page.title();
            console.log(`Page Title: ${pageTitle}`);
            if (pageTitle.includes('Captcha') || pageTitle.includes('Sorry')) {
                throw new Error('Google Search blocked by CAPTCHA. Try again later or use a different IP.');
            }

            // Wait for results container
            try {
                await page.waitForSelector('#search', { timeout: 5000 });
            } catch (e) {
                console.log('Timeout waiting for #search selector. Page might be different.');
            }

            const content = await page.content();
            const $ = cheerio.load(content);
            const searchResults: SearchResult[] = [];

            // Selector Strategy:
            // 1. Look for #search (Standard Desktop)
            // 2. Look for .g (Standard Class)
            // 3. Look for ANY h3 > a (Fallback/Legacy)

            // Try to find main results container
            const mainContent = $('#search, #res, #main');

            // Define context to search in (main content or whole body)
            const context = mainContent.length ? mainContent : $('body');

            context.find('h3').each((i: number, el: any) => {
                if (searchResults.length >= 5) return;

                const title = $(el).text().trim();

                // Find the anchor tag
                let anchor: any = $(el).find('a').first();
                if (!anchor.length) {
                    anchor = $(el).closest('a');
                }
                if (!anchor.length) {
                    anchor = $(el).parents('div').find('a').first();
                }

                const link = anchor.attr('href');

                if (title && link && link.startsWith('http') && !link.includes('google.com/')) {

                    // Snippet Extraction
                    // Start from the container of the H3 (usually a div) and look for text
                    let snippet = '';

                    // Go up to the result container level
                    const resultContainer = $(el).parents('.g').first();

                    if (resultContainer.length) {
                        snippet = resultContainer.find('.VwiC3b, .IsZvec, .st').text();
                    }

                    if (!snippet) {
                        // Fallback: Just grab the text of the parent div that isn't the title
                        const parent = $(el).parent().parent();
                        snippet = parent.text().replace(title, '').substring(0, 200);
                    }

                    if (!searchResults.some(r => r.link === link)) {
                        searchResults.push({
                            title,
                            link,
                            snippet: snippet.trim() || 'No description available',
                            details: null
                        });
                    }
                }
            });

            console.log(`Found ${searchResults.length} initial results.`);

            // If still 0, log the body text to see what page we are on
            if (searchResults.length === 0) {
                const bodyText = $('body').text().replace(/\s+/g, ' ').substring(0, 300);
                console.log(`DEBUG Page Text: ${bodyText}`);
            }

            // 2. Fetch details (Limit to top 3 to be faster)
            for (let i = 0; i < Math.min(searchResults.length, 3); i++) {
                const result = searchResults[i];
                console.log(`Fetching details for: ${result.link}`);
                try {
                    result.details = await this.getPageDetails(browser, result.link);
                } catch (err: any) {
                    console.error(`Failed: ${err.message}`);
                    result.details = { error: 'Could not fetch details' };
                }
            }

            return searchResults;

        } catch (error) {
            console.error('Error in searchAndGatherDetails:', error);
            throw error;
        } finally {
            await browser.close();
        }
    }

    async getPageDetails(browser: Browser, url: string): Promise<PageDetails> {
        // Reuse context? No, new page is safer for isolation
        const page = await browser.newPage();
        try {
            await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
            await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });

            const content = await page.content();
            const $ = cheerio.load(content);

            const metaDescription = $('meta[name="description"]').attr('content') || '';
            const metaKeywords = $('meta[name="keywords"]').attr('content') || '';
            const h1 = $('h1').first().text().trim();
            const summary = $('p').slice(0, 3).map((i: number, el: any) => $(el).text().trim()).get().join('\n\n');

            return {
                metaDescription,
                metaKeywords,
                h1,
                summary: summary.substring(0, 500) + '...'
            };
        } catch (error) {
            return { error: 'Failed to load page content' };
        } finally {
            if (!page.isClosed()) await page.close();
        }
    }
}

export default new SearchService();
