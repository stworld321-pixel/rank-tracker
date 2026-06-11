type SchemaType = "OBJECT" | "ARRAY" | "INTEGER" | "NUMBER" | "STRING";

type ScrapedData = {
    url: string;
    loadTime: number;
    statusCode: number;
    pageSize: number;
    wordCount: number;
    bodyText: string;
    metaData: {
        title: string;
        description: string;
        canonical: string;
        robots: string;
        ogTitle: string;
        ogDescription: string;
        ogImage: string;
        twitterCard: string;
        viewport: string;
        charset: string;
    };
    headings: {
        h1: number;
        h2: number;
        h3: number;
        h4: number;
        h5: number;
        h6: number;
        h1Texts: string[];
    };
    links: {
        internal: number;
        external: number;
        total: number;
    };
    images: {
        total: number;
        missingAlt: number;
        withAlt: number;
    };
};

// Generic JSON-schema-like payload for downstream AI SDK calls.
export const seoAnalysisSchema = {
    type: "OBJECT" as SchemaType,
    properties: {
        overallScore: { type: "INTEGER" as SchemaType },
        categories: {
            type: "OBJECT" as SchemaType,
            properties: {
                seo: { type: "INTEGER" as SchemaType },
                performance: { type: "INTEGER" as SchemaType },
                accessibility: { type: "INTEGER" as SchemaType },
                bestPractices: { type: "INTEGER" as SchemaType },
            },
            required: ["seo", "performance", "accessibility", "bestPractices"],
        },
        keywords: {
            type: "ARRAY" as SchemaType,
            items: {
                type: "OBJECT" as SchemaType,
                properties: {
                    word: { type: "STRING" as SchemaType },
                    count: { type: "INTEGER" as SchemaType },
                    density: { type: "NUMBER" as SchemaType },
                },
                required: ["word", "count", "density"],
            },
        },
        issues: {
            type: "ARRAY" as SchemaType,
            items: {
                type: "OBJECT" as SchemaType,
                properties: {
                    severity: {
                        type: "STRING" as SchemaType,
                        format: "enum",
                        enum: ["critical", "warning", "info"],
                    },

                    category: { type: "STRING" as SchemaType },
                    message: { type: "STRING" as SchemaType },
                    recommendation: { type: "STRING" as SchemaType },
                },
                required: ["severity", "category", "message", "recommendation"],
            },
        },
    },
    required: ["overallScore", "categories", "keywords", "issues"],
};


export function buildSeoAnalysisPrompt(scrapedData: ScrapedData) {
    return `You are an expert SEO analyst. Analyze the following website data and provide a comprehensive SEO audit.

Website URL: ${scrapedData.url}
Load Time: ${scrapedData.loadTime}ms
Status Code: ${scrapedData.statusCode}
Page Size: ${Math.round(scrapedData.pageSize / 1024)}KB
Word Count: ${scrapedData.wordCount}

META DATA:
- Title: "${scrapedData.metaData.title}" (${scrapedData.metaData.title.length} chars)
- Description: "${scrapedData.metaData.description}" (${scrapedData.metaData.description.length} chars)
- Canonical: "${scrapedData.metaData.canonical}"
- Robots: "${scrapedData.metaData.robots}"
- OG Title: "${scrapedData.metaData.ogTitle}"
- OG Description: "${scrapedData.metaData.ogDescription}"
- OG Image: "${scrapedData.metaData.ogImage}"
- Twitter Card: "${scrapedData.metaData.twitterCard}"
- Viewport: "${scrapedData.metaData.viewport}"
- Charset: "${scrapedData.metaData.charset}"

HEADINGS:
- H1: ${scrapedData.headings.h1} (texts: ${JSON.stringify(scrapedData.headings.h1Texts)})
- H2: ${scrapedData.headings.h2}
- H3: ${scrapedData.headings.h3}
- H4: ${scrapedData.headings.h4}
- H5: ${scrapedData.headings.h5}
- H6: ${scrapedData.headings.h6}

LINKS:
- Internal: ${scrapedData.links.internal}
- External: ${scrapedData.links.external}
- Total: ${scrapedData.links.total}

IMAGES:
- Total: ${scrapedData.images.total}
- Missing Alt Text: ${scrapedData.images.missingAlt}
- With Alt Text: ${scrapedData.images.withAlt}

PAGE CONTENT (first 3000 chars):
${scrapedData.bodyText}

Scoring guidelines:
- Title: 50-60 chars optimal, must exist
- Description: 150-160 chars optimal, must exist
- H1: exactly 1 is ideal
- Images: all should have alt text
- Load time: <3s good, <5s ok, >5s poor
- Page size: <3MB good
- Must have viewport meta, charset, canonical
- OG tags and Twitter cards are important
- Internal linking is good for SEO
- Word count: >300 words for content pages
- Check heading hierarchy

Severity levels must be exactly one of: "critical", "warning", or "info".
Provide 5-15 issues sorted by severity (critical first). Be specific and actionable with recommendations.
Extract top 10 keywords by frequency from the page content.`;
}
