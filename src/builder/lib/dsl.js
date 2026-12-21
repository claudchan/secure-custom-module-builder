/**
 * Repeater sub-field mini-language: parse to a node tree and serialize back.
 *
 * Format, one field per line, indentation nests under a repeater:
 *   field_name|Field Label|field_type|options...
 *   select:   name|Label|select|value:Label,other:Other|allow_null|required
 *   repeater: name|Label|repeater|max=4
 *
 * The parser mirrors SCMB_Blocks::parse_repeater_sub_field_lines(),
 * parse_repeater_sub_field_level() and build_repeater_sub_field_from_line().
 * See CLAUDE.md: keep these in sync.
 */
import { normalizeFieldName } from './names';

let nextId = 1;

/**
 * Create a unique node id.
 *
 * @return {string} Id.
 */
export function createId() {
	nextId += 1;
	return 'n' + nextId;
}

/**
 * Parse select choices ("value:Label" separated by commas or new lines).
 *
 * Mirrors SCMB_Blocks::parse_select_choices(); values are normalized there too.
 *
 * @param {string} raw Raw choices.
 * @return {Array<{value:string,label:string}>} Choices.
 */
export function parseChoices( raw ) {
	const items = String( raw ?? '' )
		.split( /[\r\n,]+/ )
		.map( ( item ) => item.trim() )
		.filter( Boolean );
	const choices = [];
	const seen = new Set();

	items.forEach( ( item ) => {
		const match = item.match( /^([^:=]*)[:=]?(.*)$/ );
		const rawValue = match ? match[ 1 ] : item;

		// PHP skips empty() values, which includes "0".
		if ( rawValue === '' || rawValue === '0' ) {
			return;
		}

		const value = normalizeFieldName( rawValue );

		if ( ! value ) {
			return;
		}

		const label = match && match[ 2 ].trim() !== '' ? match[ 2 ].trim() : value;

		// PHP keys the array by value, so a later duplicate replaces the earlier one.
		if ( seen.has( value ) ) {
			const existing = choices.find( ( choice ) => choice.value === value );
			existing.label = label;
			return;
		}

		seen.add( value );
		choices.push( { value, label } );
	} );

	return choices;
}

/**
 * Serialize choices back to text.
 *
 * @param {Array<{value:string,label:string}>} choices   Choices.
 * @param {string}                              separator "\n" for top-level fields, "," inside sub-field lines.
 * @return {string} Text.
 */
export function serializeChoices( choices, separator ) {
	return ( choices || [] )
		.filter( ( choice ) => choice.value )
		.map( ( choice ) => {
			const label = cleanChoiceLabel( choice.label );
			return label && label !== choice.value ? `${ choice.value }:${ label }` : choice.value;
		} )
		.join( separator );
}

/**
 * Remove characters that would break choice parsing from a label.
 *
 * @param {string} label Label.
 * @return {string} Clean label.
 */
export function cleanChoiceLabel( label ) {
	return String( label ?? '' ).replace( /[|,\r\n]+/g, ' ' ).trim();
}

/**
 * Remove characters that would break a sub-field line from a label.
 *
 * @param {string} label Label.
 * @return {string} Clean label.
 */
function cleanLineText( label ) {
	return String( label ?? '' ).replace( /[|\r\n]+/g, ' ' ).trim();
}

/**
 * Whether an option list contains an option (case-insensitive, trimmed).
 *
 * @param {string[]} options Options.
 * @param {string}   name    Option name.
 * @return {boolean} Whether present.
 */
function hasOption( options, name ) {
	return options.some( ( option ) => option.trim().toLowerCase() === name );
}

/**
 * Split raw text into indented lines, skipping blank ones.
 *
 * @param {string} raw Raw text.
 * @return {Array<{indent:number,text:string}>} Lines.
 */
function toLines( raw ) {
	return String( raw ?? '' )
		.split( /\r\n|\r|\n/ )
		.filter( ( line ) => line.trim() !== '' )
		.map( ( line ) => {
			const match = line.match( /^(\s*)(.*)$/ );
			return {
				indent: match[ 1 ].replace( /\t/g, '    ' ).length,
				text: match[ 2 ].trim(),
			};
		} )
		.filter( ( line ) => line.text !== '' );
}

/**
 * The editable properties of a node, used to detect changes.
 *
 * @param {Object} node Field node.
 * @return {string} Signature.
 */
export function lineSignature( node ) {
	return JSON.stringify( [
		node.name,
		node.label,
		node.type,
		node.required,
		node.type === 'select' ? node.allowNull : false,
		node.type === 'repeater' ? node.max : 0,
		node.type === 'select' ? node.choices : [],
		node.extraOptions,
	] );
}

/**
 * Signature of a list of child nodes, including nesting and order.
 *
 * @param {Object[]} nodes Nodes.
 * @return {string} Signature.
 */
export function childrenSignature( nodes ) {
	return JSON.stringify(
		( nodes || [] ).map( ( node ) => [
			lineSignature( node ),
			node.type === 'repeater' ? childrenSignature( node.children ) : '',
		] )
	);
}

/**
 * Build a node from one sub-field line.
 *
 * @param {string} text Line text without indentation.
 * @return {Object|null} Node, or null when the line has no usable name.
 */
function lineToNode( text ) {
	const parts = text.split( '|' ).map( ( part ) => part.trim() );
	const name = normalizeFieldName( parts[ 0 ] );

	if ( ! name ) {
		return null;
	}

	const type = parts[ 2 ] !== undefined && parts[ 2 ] !== '' ? parts[ 2 ] : 'text';
	const options = ( type === 'select' ? parts.slice( 4 ) : parts.slice( 3 ) ).filter( ( option ) => option !== '' );
	let max = 0;

	if ( type === 'repeater' ) {
		const maxOption = options.find( ( option ) => /^max\s*=\s*\d+$/.test( option ) );
		max = maxOption ? parseInt( maxOption.split( '=' )[ 1 ], 10 ) || 0 : 0;
	}

	const extraOptions = options.filter( ( option ) => {
		const lower = option.toLowerCase();

		if ( lower === 'required' ) {
			return false;
		}

		if ( type === 'select' && lower === 'allow_null' ) {
			return false;
		}

		return ! ( type === 'repeater' && /^max\s*=\s*\d+$/.test( option ) );
	} );

	const node = {
		id: createId(),
		name,
		label: parts[ 1 ] ?? '',
		type,
		required: hasOption( options, 'required' ),
		allowNull: type === 'select' && hasOption( options, 'allow_null' ),
		max,
		choices: type === 'select' ? parseChoices( parts[ 3 ] ?? '' ) : [],
		defaultValue: '',
		extraOptions,
		children: [],
		origin: null,
	};

	node.origin = { kind: 'sub', rawText: text, sig: lineSignature( node ) };

	return node;
}

/**
 * Parse sub-field text into a node tree.
 *
 * @param {string} raw Raw sub-field text.
 * @return {{nodes:Object[], invalidLines:number}} Parsed tree.
 */
export function parseSubFields( raw ) {
	const lines = toLines( raw );
	const state = { position: 0, invalidLines: 0 };

	const parseLevel = ( parentIndent ) => {
		const nodes = [];

		while ( state.position < lines.length ) {
			const line = lines[ state.position ];

			if ( line.indent <= parentIndent ) {
				break;
			}

			const node = lineToNode( line.text );
			state.position += 1;

			if ( ! node ) {
				state.invalidLines += 1;
				continue;
			}

			if ( node.type === 'repeater' ) {
				node.children = parseLevel( line.indent );
			} else {
				// Indented lines under a non-repeater are ignored by the renderer too.
				while ( state.position < lines.length && lines[ state.position ].indent > line.indent ) {
					state.position += 1;
					state.invalidLines += 1;
				}
			}

			nodes.push( node );
		}

		return nodes;
	};

	const nodes = parseLevel( -1 );

	return { nodes, invalidLines: state.invalidLines };
}

/**
 * Build a fresh sub-field line for a node.
 *
 * @param {Object} node Node.
 * @return {string} Line text.
 */
function buildLine( node ) {
	const parts = [ node.name, cleanLineText( node.label ), node.type ];

	if ( node.type === 'select' ) {
		parts.push( serializeChoices( node.choices, ',' ) );
	}

	const options = [ ...( node.extraOptions || [] ) ];

	if ( node.required ) {
		options.push( 'required' );
	}

	if ( node.type === 'select' && node.allowNull ) {
		options.push( 'allow_null' );
	}

	if ( node.type === 'repeater' && node.max > 0 ) {
		options.push( 'max=' + node.max );
	}

	parts.push( ...options );

	while ( parts.length > 3 && parts[ parts.length - 1 ] === '' ) {
		parts.pop();
	}

	return parts.join( '|' );
}

/**
 * Serialize a node tree back to sub-field text.
 *
 * Unchanged lines keep their original text; indentation is two spaces per level.
 *
 * @param {Object[]} nodes Nodes.
 * @param {number}   depth Current depth.
 * @return {string} Text.
 */
export function serializeSubFields( nodes, depth = 0 ) {
	const indent = '  '.repeat( depth );

	return ( nodes || [] )
		.map( ( node ) => {
			const pristine = node.origin && node.origin.kind === 'sub' && lineSignature( node ) === node.origin.sig;
			const line = indent + ( pristine ? node.origin.rawText : buildLine( node ) );

			if ( node.type === 'repeater' && node.children && node.children.length ) {
				return line + '\n' + serializeSubFields( node.children, depth + 1 );
			}

			return line;
		} )
		.join( '\n' );
}
