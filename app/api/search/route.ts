import { loadBlogPosts, loadMarketplaceItems } from "../../lib/content";

export const revalidate = 60;

export async function GET() {
  const [posts, products] = await Promise.all([
    loadBlogPosts(),
    loadMarketplaceItems(),
  ]);

  return Response.json({
    posts: posts.map((post) => ({
      title: post.title,
      slug: post.slug,
      excerpt: post.excerpt,
      tags: post.tags.slice(0, 4),
    })),
    products: products.map((item) => ({
      name: item.name,
      slug: item.slug,
      category: item.category,
      price: item.price,
    })),
  });
}

