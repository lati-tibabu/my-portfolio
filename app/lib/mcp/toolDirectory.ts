export const TOOL_GROUPS = [
  {
    group: "Blog & Comments",
    items: [
      { name: "list_blog_posts", desc: "List published or draft posts with view counts" },
      { name: "get_blog_post", desc: "Read full markdown/HTML body by slug or id" },
      { name: "create_blog_post", desc: "Publish or save draft Markdown/HTML post with auto-slug" },
      { name: "update_blog_post", desc: "Update title, slug, content, tags, cover, or draft state" },
      { name: "set_blog_publish_state", desc: "Toggle between published and draft" },
      { name: "delete_blog_post", desc: "Delete a blog post" },
      { name: "get_most_viewed_blogs", desc: "Top published posts ranked by view_count" },
      { name: "list_blog_comments", desc: "Inspect reader comments" },
      { name: "moderate_blog_comment", desc: "Approve, hide, or delete a comment" },
    ],
  },
  {
    group: "Products & Graphics",
    items: [
      { name: "list_marketplace_items", desc: "List products or filter to the ordered homepage selection" },
      { name: "get_marketplace_item", desc: "Read a product’s full listing by ID or slug" },
      { name: "set_featured_marketplace_items", desc: "Choose and order up to six homepage products" },
      { name: "create_marketplace_item", desc: "Publish a new product listing" },
      { name: "update_marketplace_item", desc: "Update product metadata, price, or HTML details" },
      { name: "delete_marketplace_item", desc: "Delete a product listing" },
      { name: "list_graphics", desc: "List graphics portfolio items" },
      { name: "get_graphic", desc: "Read a graphic’s image and full entry by ID or slug" },
      { name: "create_graphic", desc: "Add a new poster, banner, or brand item" },
      { name: "update_graphic", desc: "Edit an existing graphic entry" },
      { name: "delete_graphic", desc: "Remove a graphic entry" },
    ],
  },
  {
    group: "Notes",
    items: [
      { name: "list_notes / get_note / create_note / update_note / delete_note", desc: "Search and manage private Markdown and HTML notes" },
      { name: "set_note_cover_image / set_note_sharing", desc: "Manage cover images and public share links" },
      { name: "list_note_folders / create_note_folder / move_note_to_folder", desc: "Find and create folders and move notes between them" },
      { name: "set_note_folder_sharing", desc: "Share a folder and its subfolders with one read-only link" },
    ],
  },
  {
    group: "Movies & Watch Tracker",
    items: [
      { name: "list_movies / get_movie / create_movie / import_movies / update_movie / delete_movie", desc: "Manage movie descriptions, cast, posters, banners, trailers, and ratings" },
      { name: "list_movie_viewings / log_movie_viewing / update_movie_viewing / delete_movie_viewing", desc: "Manage watch and rewatch history" },
      { name: "list_movie_projects / get_movie_project / create_movie_project / update_movie_project / delete_movie_project", desc: "Manage watch projects, schedules, and archives" },
      { name: "replace_movie_project_queue / set_project_movie_watched", desc: "Reorder movie queues and track progress" },
    ],
  },
  {
    group: "Personal Workspace",
    items: [
      { name: "list_inbox_items / capture_inbox_item / suggest_inbox_triage / convert_inbox_item / archive_inbox_item", desc: "Capture and triage inbox items" },
      { name: "list_projects / get_project / create_project / update_project / delete_project", desc: "Manage projects and their status" },
      { name: "upsert_project_milestone / add_project_update", desc: "Manage project milestones and progress updates" },
      { name: "list_tasks / create_task / update_task / delete_task", desc: "Manage tasks and due dates" },
      { name: "list_follow_ups / create_follow_up / update_follow_up / delete_follow_up", desc: "Track follow-ups and waiting items" },
      { name: "get_today_brief", desc: "See due tasks, follow-ups, and projects needing attention" },
    ],
  },
  {
    group: "Reading & Reviews",
    items: [
      { name: "list_reading_items / create_reading_item / update_reading_item / delete_reading_item", desc: "Manage reading items and progress" },
      { name: "get_weekly_review_context / save_weekly_review / list_weekly_reviews", desc: "Prepare, save, and revisit weekly reviews" },
    ],
  },
  {
    group: "Finance & Money Flow",
    items: [
      { name: "list_finance_accounts / upsert_finance_account", desc: "Manage bank, wallet, and cash accounts with balances" },
      { name: "list_finance_categories / upsert_finance_category", desc: "Manage income, expense, transfer, and fee categories" },
      { name: "record_finance_transaction / bulk_import_finance_transactions", desc: "Log debits, credits, internal transfers, or SMS batches" },
      { name: "list_finance_transactions / update_finance_transaction / delete_finance_transaction", desc: "Search, edit, tag ATM/held/pass-through, or remove entries" },
      { name: "get_finance_summary / get_finance_reconciliation", desc: "Monthly money flow, fees, gaps, and review queue" },
      { name: "list_finance_recurring / upsert_finance_recurring / log_finance_recurring / delete_finance_recurring", desc: "Recurring bills, subscriptions, and repeating income" },
      { name: "list_finance_plans / upsert_finance_plan / complete_finance_plan / delete_finance_plan", desc: "Planned future purchases and expected inflows" },
      { name: "list_finance_savings / upsert_finance_savings / adjust_finance_savings / delete_finance_savings", desc: "Savings goals with deposits, withdrawals, and target pace" },
      { name: "list_finance_budgets / upsert_finance_budget / delete_finance_budget", desc: "Monthly spending limits per category" },
    ],
  },
  {
    group: "Playlists",
    items: [
      { name: "list_playlists / get_playlist / create_playlist / update_playlist / delete_playlist", desc: "Manage playlists and their settings" },
      { name: "add_playlist_track / update_playlist_track / remove_playlist_track / reorder_playlist_tracks", desc: "Manage playlist tracks and play order" },
      { name: "set_playlist_sharing", desc: "Enable or revoke a public read-only playlist link" },
    ],
  },
  {
    group: "Resume",
    items: [
      { name: "upload_resume", desc: "Publish a PDF from an attachment, URL, or base64" },
      { name: "get_current_resume", desc: "Get the published resume and public URL" },
      { name: "list_resume_versions", desc: "List saved resume versions and IDs" },
      { name: "restore_resume_version", desc: "Publish a saved resume version by ID" },
    ],
  },
  {
    group: "Site Sections, Media & Analytics",
    items: [
      { name: "get_hero_content / update_hero_content", desc: "Read or update homepage hero & availability" },
      { name: "list_testimonials / create_testimonial / update_testimonial / delete_testimonial", desc: "Manage client testimonials" },
      { name: "list_dev_journey / upsert_dev_journey / delete_dev_journey", desc: "Manage project journey slides" },
      { name: "list_stats / upsert_stat / delete_stat", desc: "Manage homepage numbers panel" },
      { name: "list_certifications / upsert_certification / delete_certification", desc: "Manage About certifications" },
      { name: "upload_media", desc: "Upload an image from an attachment, HTTPS URL, or base64. Local stdio also accepts a file path." },
      { name: "search_portfolio_content", desc: "Search across blogs, products, graphics, and projects" },
      { name: "get_portfolio_analytics", desc: "Visitor traffic summary + top blog posts" },
    ],
  },
];
