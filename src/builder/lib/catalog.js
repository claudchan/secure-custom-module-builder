/**
 * Field type palette and dashicon list.
 */
import { __ } from '@wordpress/i18n';

export const FIELD_TYPE_GROUPS = [
	{
		label: __( 'Content', 'secure-custom-module-builder' ),
		types: [
			{ type: 'text', label: __( 'Text', 'secure-custom-module-builder' ), icon: 'editor-textcolor' },
			{ type: 'textarea', label: __( 'Textarea', 'secure-custom-module-builder' ), icon: 'editor-paragraph' },
			{ type: 'wysiwyg', label: __( 'Rich text', 'secure-custom-module-builder' ), icon: 'editor-kitchensink' },
		],
	},
	{
		label: __( 'Media & links', 'secure-custom-module-builder' ),
		types: [
			{ type: 'image', label: __( 'Image', 'secure-custom-module-builder' ), icon: 'format-image' },
			{ type: 'url', label: __( 'Link / URL', 'secure-custom-module-builder' ), icon: 'admin-links' },
		],
	},
	{
		label: __( 'Choice', 'secure-custom-module-builder' ),
		types: [
			{ type: 'select', label: __( 'Select', 'secure-custom-module-builder' ), icon: 'menu-alt' },
			{ type: 'checkbox', label: __( 'Checkbox', 'secure-custom-module-builder' ), icon: 'yes-alt' },
			{ type: 'true_false', label: __( 'True / False', 'secure-custom-module-builder' ), icon: 'controls-repeat' },
		],
	},
	{
		label: __( 'Layout', 'secure-custom-module-builder' ),
		types: [ { type: 'repeater', label: __( 'Repeater', 'secure-custom-module-builder' ), icon: 'list-view' } ],
	},
];

const TYPE_INFO = FIELD_TYPE_GROUPS.reduce( ( map, group ) => {
	group.types.forEach( ( item ) => {
		map[ item.type ] = item;
	} );
	return map;
}, {} );

/**
 * Display info for a field type (unknown types keep their raw name).
 *
 * @param {string} type Field type.
 * @return {{type:string,label:string,icon:string}} Info.
 */
export function getTypeInfo( type ) {
	return TYPE_INFO[ type ] || { type, label: type, icon: 'admin-generic' };
}

export const DASHICONS = [
	'admin-post', 'admin-page', 'admin-media', 'admin-links', 'admin-comments', 'admin-appearance', 'admin-plugins',
	'admin-users', 'admin-tools', 'admin-settings', 'admin-network', 'admin-home', 'admin-generic', 'admin-collapse',
	'admin-site', 'admin-site-alt3', 'align-center', 'align-full-width', 'align-left', 'align-right', 'align-wide',
	'analytics', 'archive', 'art', 'awards', 'backup', 'bank', 'block-default', 'book', 'book-alt', 'building',
	'businessman', 'businessperson', 'button', 'calendar', 'calendar-alt', 'camera', 'carrot', 'cart', 'category',
	'chart-area', 'chart-bar', 'chart-line', 'chart-pie', 'clipboard', 'clock', 'cloud', 'columns', 'cover-image',
	'dashboard', 'database', 'desktop', 'download', 'edit', 'editor-quote', 'editor-table', 'editor-ul', 'editor-ol',
	'email', 'email-alt', 'embed-generic', 'embed-photo', 'embed-video', 'excerpt-view', 'feedback', 'filter', 'flag',
	'food', 'format-aside', 'format-audio', 'format-chat', 'format-gallery', 'format-image', 'format-quote',
	'format-status', 'format-video', 'forms', 'games', 'grid-view', 'groups', 'hammer', 'heading', 'heart', 'hourglass',
	'id', 'id-alt', 'images-alt', 'images-alt2', 'info', 'info-outline', 'laptop', 'layout', 'lightbulb', 'list-view',
	'location', 'location-alt', 'lock', 'megaphone', 'menu', 'menu-alt', 'microphone', 'money-alt', 'nametag',
	'networking', 'open-folder', 'palmtree', 'paperclip', 'performance', 'phone', 'portfolio', 'products',
	'playlist-video', 'plus-alt', 'post-status', 'pressthis', 'printer', 'privacy', 'products', 'rest-api', 'rss',
	'schedule', 'screenoptions', 'search', 'share', 'shield', 'shield-alt', 'slides', 'smartphone', 'smiley',
	'sort', 'star-filled', 'star-half', 'store', 'superhero', 'table-col-after', 'table-row-after', 'tablet', 'tag',
	'testimonial', 'text', 'text-page', 'thumbs-up', 'tickets-alt', 'translation', 'trophy', 'universal-access',
	'update', 'upload', 'video-alt3', 'visibility', 'warning', 'welcome-learn-more', 'welcome-widgets-menus',
	'yes-alt',
].filter( ( icon, index, all ) => all.indexOf( icon ) === index );
