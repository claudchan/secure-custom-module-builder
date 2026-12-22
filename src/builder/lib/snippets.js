/**
 * Template snippets for fields. Same output as the classic Field Snippets
 * panel in assets/js/admin.js.
 */
import { __ } from '@wordpress/i18n';
import { templateName } from './model';

const spaces = ( count ) => ' '.repeat( count );

const escapeClass = ( value ) => String( value ).replace( /[^a-zA-Z0-9_-]/g, '-' );

/**
 * Snippet for a URL field.
 *
 * @param {string} name Template name.
 * @return {string} Snippet.
 */
function urlSnippet( name ) {
	return `<a href="{{${ name }}}"{{#if ${ name }__target}} target="_blank" rel="noopener noreferrer nofollow"{{/if}}>{{${ name }}}</a>`;
}

/**
 * Snippet for a non-repeater field.
 *
 * @param {string} name Template name.
 * @param {string} type Field type.
 * @return {string} Snippet.
 */
function leafSnippet( name, type ) {
	if ( type === 'image' ) {
		return `{{#if ${ name }}}<img src="{{${ name }__url}}" alt="{{${ name }__alt}}">{{/if}}`;
	}

	if ( type === 'url' ) {
		return urlSnippet( name );
	}

	if ( type === 'checkbox' || type === 'true_false' ) {
		return `{{#if ${ name }}}\n  \n{{/if}}`;
	}

	return `{{${ name }}}`;
}

/**
 * Inner snippet lines for repeater children.
 *
 * @param {Object[]} nodes      Child nodes.
 * @param {number}   indentSize Indent.
 * @return {string} Snippet.
 */
function repeaterChildren( nodes, indentSize ) {
	const indent = spaces( indentSize );

	return nodes
		.map( ( node ) => {
			const name = templateName( node );

			if ( node.type === 'repeater' ) {
				const inner = node.children.length
					? repeaterChildren( node.children, indentSize + 2 )
					: spaces( indentSize + 2 ) + '{{sub_field_name}}';

				return `${ indent }{{#${ name }}}\n${ inner }\n${ indent }{{/${ name }}}`;
			}

			return `${ indent }<div class="${ escapeClass( name ) }">${ leafSnippet( name, node.type ) }</div>`;
		} )
		.join( '\n' );
}

/**
 * Build the template snippet for a field.
 *
 * @param {Object} node Field node.
 * @return {string} Snippet.
 */
export function buildSnippet( node ) {
	const name = templateName( node );

	if ( ! name ) {
		return '';
	}

	if ( node.type === 'repeater' ) {
		const inner = node.children.length ? repeaterChildren( node.children, 2 ) : '  {{sub_field_name}}';

		return `{{#${ name }}}\n  <div class="{{#if __first}}active{{/if}}">\n${ inner }\n  </div>\n{{/${ name }}}`;
	}

	return leafSnippet( name, node.type );
}

/**
 * Template tags a field makes available, for the inspector's tag list.
 * Matches the helpers SCMB_Blocks adds to the rendering context.
 *
 * @param {Object} node Field node.
 * @return {Array<{tag:string,insert:?string,hint:string}>} Tags; `insert` is the text inserted when it differs from `tag`.
 */
export function fieldTags( node ) {
	const name = templateName( node );

	if ( ! name ) {
		return [];
	}

	if ( node.type === 'repeater' ) {
		return [
			{ tag: `{{#${ name }}}…{{/${ name }}}`, insert: `{{#${ name }}}\n\n{{/${ name }}}`, hint: __( 'loop over rows', 'secure-custom-module-builder' ) },
			{ tag: `{{${ name }__count}}`, hint: __( 'number of rows', 'secure-custom-module-builder' ) },
			{ tag: '{{__index}}', hint: __( '0, 1, 2… inside the loop', 'secure-custom-module-builder' ) },
			{ tag: '{{__position}}', hint: __( '1, 2, 3… inside the loop', 'secure-custom-module-builder' ) },
			{ tag: '{{#if __first}}', insert: '{{#if __first}}{{/if}}', hint: __( 'first row', 'secure-custom-module-builder' ) },
			{ tag: '{{#if __last}}', insert: '{{#if __last}}{{/if}}', hint: __( 'last row', 'secure-custom-module-builder' ) },
		];
	}

	const tags = [ { tag: `{{${ name }}}`, hint: node.type === 'image' ? __( 'attachment ID', 'secure-custom-module-builder' ) : __( 'value', 'secure-custom-module-builder' ) } ];

	if ( node.type === 'image' ) {
		tags.push( { tag: `{{${ name }__url}}`, hint: __( 'image URL', 'secure-custom-module-builder' ) }, { tag: `{{${ name }__alt}}`, hint: __( 'alt text', 'secure-custom-module-builder' ) } );
	}

	if ( node.type === 'url' ) {
		tags.push( {
			tag: `{{#if ${ name }__target}}`,
			insert: `{{#if ${ name }__target}} target="_blank" rel="noopener noreferrer"{{/if}}`,
			hint: __( 'open in new tab', 'secure-custom-module-builder' ),
		} );
	}

	tags.push( { tag: `{{#if ${ name }}}`, insert: `{{#if ${ name }}}{{/if}}`, hint: __( 'only if filled in', 'secure-custom-module-builder' ) } );

	return tags;
}
