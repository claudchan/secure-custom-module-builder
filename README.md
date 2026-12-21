# Secure Custom Module Builder (SCMB)

Contributors: claudchan  
Tags: blocks, acf, gutenberg, module builder, custom blocks  
Requires at least: 6.0  
Tested up to: 7.1.2  
Requires PHP: 8.5  
Stable tag: 1.0.31  
License: GPLv2 or later  
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Build custom Gutenberg blocks with a visual interface - like HubSpot modules for WordPress

## Description

This plugin provides a secure framework for developers to create custom modules without relying on bulky third-party page builders. It enforces strict data validation and uses nonces for enhanced security.

## Installation

### A. Manual Installation (The Developer Way)

1.  Download the latest release ZIP file.
2.  Unzip the file.
3.  Upload the `secure-custom-module-builder` folder to the `/wp-content/plugins/` directory.
4.  Activate the plugin through the 'Plugins' menu in WordPress.

### B. Git Clone (Recommended for Contribution)

1.  Navigate to your WordPress installation's plugins directory:
    `cd /path/to/wp-content/plugins/`
2.  Clone the repository:
    `git clone https://github.com/claudchan/secure-custom-module-builder.git`
3.  Activate the plugin through the 'Plugins' menu in WordPress.

## Usage

Once activated, navigate to **Module Builder** in the WordPress admin sidebar.

* **Create a module:** Click **Add New Module**, configure the label, fields, HTML template, CSS, and JavaScript, then publish.
* **Insert a module:** Open any post or page in the Gutenberg editor. Find your module in the block inserter under its configured category (default: Custom). Insert it like any other block and fill in the fields in the block sidebar.
* **Manage settings:** Go to **Module Builder > Settings** to configure global editor CSS.
* **Import / Export modules:** Go to **Module Builder > Import / Export** to transfer modules between sites as JSON packages.
* **View sitewide usage:** Go to **Module Builder > Module Insights** to see where each module is used across the site.

## Changelog

### 1.0.31
* Fixed the resizable Block Inspector leaving an empty white column (with the drag handle) on screen after the sidebar is toggled closed.
Core keeps the outer sidebar column mounted when no panel is open, so the forced width now applies only while a panel is present.

### 1.0.30
* Fixed a broken regular expression in the module JavaScript validator that logged "missing terminating ] for character class" warnings and null-argument deprecation notices on every page load for modules with custom JavaScript.
* The bracket-balance check on module JavaScript now runs as intended (it was previously always passing). Module scripts with unbalanced brackets are no longer loaded; module HTML and CSS are unaffected.

### 1.0.29
* Added live-rendered block inserter previews using sample field values when a module has no preview thumbnail.

### 1.0.28
* Added a resizable Block Inspector sidebar to the Gutenberg block editor.
Content editors can drag the left edge of the sidebar to any width between 220 px and 1200 px.
The chosen width persists across sessions via `localStorage` (`scmbInspectorWidth`) and is restored automatically on the next page load.
Keyboard users can resize with `ArrowLeft` / `ArrowRight` (5 px) or `Shift+Arrow` (20 px).
The handle is hidden and the sidebar is fixed at 340 px on viewports narrower than 960 px.

### 1.0.27
* Fixed README.md: corrected Git clone URL placeholder, removed nonexistent shortcode from Usage section, replaced placeholder Contributing section, and filled in missing changelog entries for versions 1.0.8, 1.0.10, 1.0.15, and 1.0.16.

### 1.0.26
* Added a new "Module Insights" admin page under Module Builder displaying sitewide block usage metrics for all custom modules.
* Includes a sortable post and page usage table with direct Gutenberg edit and view links, real-time title search, and client-side module toggling.

### 1.0.25
* The "Open in New Tab" companion checkbox now renders at half width instead of spanning the full row, so it reads as a checkbox rather than a full-width bar. The URL field's own width is unchanged.

### 1.0.24
* Fixed repeaters unexpectedly losing their compact table layout after adding a URL field. The auto-added "Open in New Tab" companion checkbox no longer counts against the 3-field compact-layout limit — only the fields you actually type in the Sub-fields DSL do.

### 1.0.23
* URL field link suggestions no longer skip searching only for `http…`/`#…` values — `mailto:`, `tel:`, and any relative/protocol-relative path starting with `/` are now also treated as already-resolved values instead of search terms.
* Fixed the URL field suggestion dropdown not following its input when the page (or an inner scroll container, such as the block editor sidebar) is scrolled while it's open.

### 1.0.22
* Fixed the "Open in New Tab" macro (`{{field_name__target}}`) not working for URL fields inside repeaters (including nested repeaters). Repeater row values were run through the general-purpose field name normalizer, which collapsed the field's intentional double underscore into a single one before the value reached the template, so the macro never matched. Top-level URL fields were unaffected.

### 1.0.21
* Raised the minimum required PHP version to 8.5, after auditing the codebase for PHP 7.4-8.5 breaking/deprecated changes and finding none; no code changes were needed for compatibility.
* URL fields (top-level and repeater sub-fields, including nested repeaters) now show a link-suggestion autocomplete when editing a block, searching published pages, posts, custom post types, and post type archive pages (3+ characters, skipped once the field already holds a resolved `http…`/`#…` value).
* Every URL field now automatically gets an "Open in New Tab" checkbox, exposed in templates as `{{field_name__target}}` (`target="_blank" rel="noopener noreferrer nofollow"` when checked).
* Fixed the Field Snippets panel to generate the same smart `<a href>`/`<img src>`/`{{#if}}` snippets for repeater sub-fields that it already generated for top-level fields.

### 1.0.20
* Fixed the ACF dependency check incorrectly accepting the free Advanced Custom Fields plugin, which silently left the plugin active with no working blocks since ACF Free doesn't include the Blocks or Repeater features SCMB requires. The check now specifically requires Secure Custom Fields or ACF PRO, and the deactivation notice points users to the correct plugin.

### 1.0.19
* Replaced the multi-select list box in Module Builder Import/Export with a checkbox list for choosing specific modules to export, adding select all/none controls and a live selection count.

### 1.0.18
* Text and Textarea module fields now render `<span>`, `<i>`, `<br>`, `<em>`, and `<strong>` tags instead of escaping them as literal text; all other HTML in these fields is still stripped.
* Added a Module Builder Settings page for entering global custom CSS loaded inside the Gutenberg block editor.

### 1.0.17
* Fixed JSON module imports on Windows/LocalWP by preserving PHP upload temp paths.
* Relaxed JSON upload MIME validation while still validating package contents with JSON parsing.
* Improved imported ACF module metadata saving by using known field keys.

### 1.0.14
* Improved Plugin Check compatibility for private GitHub-distributed builds.
* Updated text domain usage, nonce/input handling, import validation, and escaping annotations.
* Switched module frontend JavaScript output to WordPress inline script APIs while preserving once-per-module execution.

### 1.0.16
* Added support for forms in module templates, including `<form>`, `<input>`, `<label>`, `<select>`, `<textarea>`, `<button>`, `<fieldset>`, `<legend>`, `<datalist>`, `<output>`, `<option>`, and `<optgroup>` tags.

### 1.0.15
* Fixed CSS minification incorrectly stripping whitespace inside selector and property values.

### 1.0.13
* Added repeater count helpers for templates, including `repeater_name__count` and `repeater_name__has_multiple`.
* Added numeric comparisons in template conditionals, such as `{{#if market_list__count > 1}}`.

### 1.0.12
* Added nested repeater sub-fields using indentation, for example `item_tags|Tags|repeater|max=4` followed by indented child fields.

### 1.0.11
* Added select choices for top-level module fields using `value:Label` pairs separated by commas or new lines.
* Added Allow Null support for top-level select module fields.

### 1.0.10
* Improved module field key autofill to generate stable, collision-free slugs on save.

### 1.0.9
* Added module preview thumbnail uploads for Gutenberg inserter previews.
* Added export/import support for preview thumbnail attachment IDs and single-instance settings.
* Improved replace imports so exact title matches can be overwritten when module keys differ.

### 1.0.8
* Improved block editor field UI with clearer field group layouts and sidebar presentation.

### 1.0.7
* Added repeater row helpers for templates: `__first`, `__last`, `__index`, and `__position`.
* Normalized module field names to lowercase underscores while typing, pasting, importing, registering, and rendering.
* Added an optional Max Rows setting for repeater fields.
* Added select choices for repeater sub-fields using `field_name|Field Label|select|value:Label,other:Other Label`, with optional `|allow_null`.
* Added module field snippet Copy and Insert actions for HTML templates.

### 1.0.6
* Added a plugin-row "Check for update" action that clears SCMB and WordPress update caches.

### 1.0.5
* Added stable module keys for safer cross-site module identity.
* Added Module Builder > Import / Export with SCMB JSON package downloads.
* Added import preview and matching by module key to avoid same-name module conflicts.

### 1.0.4
* Allowed canvas elements in rendered module templates for interactive frontend modules.

### 1.0.3
* Fixed DOMContentLoaded wrapper stripping for arrow-function module scripts to prevent stray closing tokens in generated frontend JavaScript.

### 1.0.2
* Fixed dependency detection so SCMB remains active with ACF-compatible Secure Custom Fields installs.

### 1.0.1
* Fixed frontend JavaScript wrapper output to prevent malformed DOMContentLoaded initialization and duplicate module execution.

### 1.0.0
* Initial stable release.
* Added core module creation API.
* Implemented security nonces on all form submissions.

## Contributing

Contributions are welcome.
Please open an issue or submit a pull request on [GitHub](https://github.com/claudchan/secure-custom-module-builder).

## License

This project is licensed under the **GNU General Public License v2.0 or later** (GPL-2.0+). See the `LICENSE` file for full details.
