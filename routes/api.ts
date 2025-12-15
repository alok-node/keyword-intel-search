import express, { Request, Response, Router } from 'express';
import searchService from '../services/searchService';

const router: Router = express.Router();

router.post('/search', async (req: Request, res: Response) => {
    try {
        const { keyword } = req.body;
        if (!keyword) {
            res.status(400).json({ error: 'Keyword is required' });
            return;
        }

        console.log(`Received search request for: ${keyword}`);
        const results = await searchService.searchAndGatherDetails(keyword);
        res.json({ success: true, data: results });
    } catch (error: any) {
        console.error('Search error:', error);
        res.status(500).json({ error: 'Failed to fetch search results', details: error.message });
    }
});

export default router;
