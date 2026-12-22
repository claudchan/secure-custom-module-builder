/**
 * Template tag checker for the HTML editor.
 *
 * The PHP engine (SCMB_Blocks::find_template_section_boundaries()) pairs
 * {{#if}}/{{/if}} and {{#name}}/{{/name}} independently and silently drops
 * anything it cannot pair, so crossed or unclosed tags render wrong without
 * any error. This walks the same tags with one stack, like HTML nesting, and
 * reports where the structure breaks. It only warns; it never blocks a save.
 */
import { __, sprintf } from '@wordpress/i18n';
import { templateName } from './model';
import { isContainer } from './tree';

// Same tag grammar as the PHP engine (TEMPLATE_NAME_PATTERN = [a-zA-Z_][a-zA-Z0-9_]*).
const TAG_PATTERN = /\{\{\s*(#if\s+[^}]+|#[a-zA-Z_][a-zA-Z0-9_]*|\/if|\/[a-zA-Z_][a-zA-Z0-9_]*|else)\s*\}\}/g;
// Any {{…}} that starts like a control tag ({{#…}}, {{/…}}, {{else…}}).
const CONTROL_LIKE = /\{\{\s*(?:[#/]|else\b)[^}]*\}\}/g;

/**
 * Blank out HTML comments (the engine strips them first) but keep newlines,
 * so offsets and line numbers still match the editor.
 *
 * @param {string} html Template.
 * @return {string} Template with comments blanked.
 */
function blankComments( html ) {
	const blank = ( match ) => match.replace( /[^\n]/g, ' ' );

	return html.replace( /<!--[\s\S]*?-->/g, blank ).replace( /<!--[\s\S]*$/, blank );
}

/**
 * Every repeater name in the field tree, at any depth.
 *
 * @param {Object[]} nodes Field tree.
 * @param {Set}      names Collected names.
 * @return {Set} Names.
 */
function repeaterNames( nodes, names = new Set() ) {
	nodes.forEach( ( node ) => {
		if ( isContainer( node ) ) {
			const name = templateName( node );

			if ( name ) {
				names.add( name );
			}

			repeaterNames( node.children, names );
		}
	} );

	return names;
}

/**
 * Shorten a tag for a message.
 *
 * @param {string} text Tag text.
 * @return {string} Display text.
 */
function shortTag( text ) {
	const clean = text.replace( /\s+/g, ' ' );
	return clean.length > 40 ? clean.slice( 0, 37 ) + '…}}' : clean;
}

/**
 * Check a template's control tags.
 *
 * @param {string}    html   HTML template.
 * @param {?Object[]} fields Field tree, to check that {{#name}} sections name a repeater.
 * @return {Array<{line:number,ch:number,message:string}>} Problems, in template order. Lines are 1-based.
 */
export function checkTemplate( html, fields ) {
	const source = blankComments( String( html || '' ) );
	const problems = [];

	if ( ! source.includes( '{{' ) ) {
		return problems;
	}

	const lineStarts = [ 0 ];

	for ( let i = 0; i < source.length; i++ ) {
		if ( source[ i ] === '\n' ) {
			lineStarts.push( i + 1 );
		}
	}

	const position = ( offset ) => {
		let low = 0;
		let high = lineStarts.length - 1;

		while ( low < high ) {
			const mid = Math.ceil( ( low + high ) / 2 );

			if ( lineStarts[ mid ] <= offset ) {
				low = mid;
			} else {
				high = mid - 1;
			}
		}

		return { line: low + 1, ch: offset - lineStarts[ low ] };
	};

	const report = ( offset, message ) => problems.push( { ...position( offset ), offset, message } );
	const lineOf = ( offset ) => position( offset ).line;
	const repeaters = fields ? repeaterNames( fields ) : null;
	const recognised = new Set();
	const stack = [];
	const unclosed = [];
	let match;

	TAG_PATTERN.lastIndex = 0;

	while ( ( match = TAG_PATTERN.exec( source ) ) ) {
		const tag = match[ 1 ];
		const text = match[ 0 ];
		const offset = match.index;

		recognised.add( offset );

		if ( /^#if\s/.test( tag ) ) {
			stack.push( { kind: 'if', name: 'if', text, offset, hasElse: false } );
		} else if ( tag === '#if' ) {
			report(
				offset,
				__( '{{#if}} needs a condition, for example {{#if heading}}.', 'secure-custom-module-builder' )
			);
			stack.push( { kind: 'if', name: 'if', text, offset, hasElse: false } );
		} else if ( tag.startsWith( '#' ) ) {
			const name = tag.slice( 1 );

			if ( repeaters && ! repeaters.has( name ) ) {
				report(
					offset,
					sprintf(
						/* translators: 1: template tag, 2: field name. */
						__( '%1$s loops over a repeater, but there is no repeater field named "%2$s", so this section never shows. Use {{#if %2$s}} for a condition.', 'secure-custom-module-builder' ),
						text,
						name
					)
				);
			}

			stack.push( { kind: 'section', name, text, offset } );
		} else if ( tag === 'else' ) {
			const top = stack[ stack.length - 1 ];

			if ( ! top || top.kind !== 'if' ) {
				report(
					offset,
					top
						? sprintf(
								/* translators: 1: open template tag, 2: its line number. */
								__( '{{else}} only works directly inside an {{#if}}, but the nearest open tag is %1$s (line %2$d). It is ignored.', 'secure-custom-module-builder' ),
								shortTag( top.text ),
								lineOf( top.offset )
						  )
						: __( '{{else}} is not inside an {{#if}}…{{/if}}, so it is ignored.', 'secure-custom-module-builder' )
				);
			} else if ( top.hasElse ) {
				report(
					offset,
					sprintf(
						/* translators: 1: template tag, 2: its line number. */
						__( 'A second {{else}} in %1$s (line %2$d) is ignored; only the first one counts.', 'secure-custom-module-builder' ),
						shortTag( top.text ),
						lineOf( top.offset )
					)
				);
			} else {
				top.hasElse = true;
			}
		} else {
			// Closing tag: {{/if}} or {{/name}}.
			const name = tag.slice( 1 );
			const kind = name === 'if' ? 'if' : 'section';
			let matchIndex = -1;

			for ( let i = stack.length - 1; i >= 0; i-- ) {
				if ( stack[ i ].kind === kind && stack[ i ].name === name ) {
					matchIndex = i;
					break;
				}
			}

			if ( matchIndex < 0 ) {
				// The late close of a tag already reported as not closed in time: one problem, not two.
				const lateIndex = unclosed.findIndex( ( open ) => open.kind === kind && open.name === name );

				if ( lateIndex >= 0 ) {
					unclosed.splice( lateIndex, 1 );
					continue;
				}

				report(
					offset,
					sprintf(
						/* translators: %s: closing template tag. */
						__( '%s has no matching opening tag.', 'secure-custom-module-builder' ),
						text
					)
				);
				continue;
			}

			// Anything opened after the match must close first.
			stack.splice( matchIndex + 1 ).forEach( ( open ) => {
				unclosed.push( open );
				report(
					open.offset,
					sprintf(
						/* translators: 1: open template tag, 2: closing tag it needs, 3: closing tag found first, 4: line of that closing tag. */
						__( '%1$s is not closed. Add %2$s before %3$s on line %4$d.', 'secure-custom-module-builder' ),
						shortTag( open.text ),
						open.kind === 'if' ? '{{/if}}' : `{{/${ open.name }}}`,
						text,
						lineOf( offset )
					)
				);
			} );
			stack.pop();
		}
	}

	stack.forEach( ( open ) =>
		report(
			open.offset,
			sprintf(
				/* translators: 1: open template tag, 2: closing tag it needs. */
				__( '%1$s is never closed. Add %2$s where it should end.', 'secure-custom-module-builder' ),
				shortTag( open.text ),
				open.kind === 'if' ? '{{/if}}' : `{{/${ open.name }}}`
			)
		)
	);

	// Control-looking tags the engine does not understand, e.g. {{/ if}} or {{#if}}.
	CONTROL_LIKE.lastIndex = 0;

	while ( ( match = CONTROL_LIKE.exec( source ) ) ) {
		if ( ! recognised.has( match.index ) ) {
			report(
				match.index,
				sprintf(
					/* translators: %s: template tag. */
					__( '%s is not a valid tag and will be removed from the output.', 'secure-custom-module-builder' ),
					shortTag( match[ 0 ] )
				)
			);
		}
	}

	return problems.sort( ( a, b ) => a.offset - b.offset ).map( ( { line, ch, message } ) => ( { line, ch, message } ) );
}
