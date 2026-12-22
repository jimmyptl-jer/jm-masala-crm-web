/** Answer of GET /search (API services/search.service.ts). Kept here until it moves to lib/types.ts. */
export type SearchType = 'buyer' | 'inquiry' | 'quote' | 'pi' | 'order' | 'invoice' | 'payment' | 'dispatch' | 'lot';
export interface SearchResult { type: SearchType; id: string; number: string; buyer_id: string | null; buyer_name: string | null; detail: string; path: string }
export interface SearchAnswer { q: string; data: SearchResult[]; total: number }
