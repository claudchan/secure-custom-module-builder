/**
 * Convert between stored module data and the builder's editable state.
 *
 * Preservation rule: any stored value the user did not change is sent back
 * exactly as it was loaded (the server applies the same rule), so opening and
 * saving an existing module never rewrites its data.
 */
import { __, sprintf } from '@wordpress/i18n';
import {
	createId,
	parseChoices,
	serializeChoices,
	parseSubFields,
	serializeSubFields,
	childrenSignature,
} from './dsl';
import { normalizeFieldName } from './names';

export const ROW_KEYS = [
	'field_label',
	'field_name',
	'field_type',
	'field_default',
	'field_choices',
	'field_allow_null',
	'field_required',
	'field_sub_fields',
	'field_repeater_max',
];

export const DEFAULT_CONFIG = {
	module_label: '',
	module_key: '',
	module_category: 'custom',
	module_icon: 'admin-post',
	module_description: '',
	module_preview_image: '',
	module_status: '1',
	module_single_instance: '0',
	module_compact_code: '0',
};

/**
 * Whether a stored boolean-ish value is on.
 *
 * @param {string} value Stored value.
 * @return {boolean} On.
 */
export function isOn( value ) {
	return [ '1', 'true', 'yes', 'on' ].includes( String( value ?? '' ).trim().toLowerCase() );
}

/**
 * Parse a stored max-rows value.
 *
 * @param {string} value Stored value.
 * @return {number} Max rows (0 = unlimited).
 */
function parseMax( value ) {
	const max = parseInt( value, 10 );
	return Number.isFinite( max ) && max > 0 ? max : 0;
}

/**
 * Build a node from a stored module_fields row.
 *
 * @param {Object} row   Stored row (raw strings).
 * @param {number} index Row index.
 * @return {Object} Node.
 */
function rowToNode( row, index ) {
	const type = row.field_type || 'text';
	const parsed = parseSubFields( row.field_sub_fields );

	return {
		id: createId(),
		name: row.field_name,
		label: row.field_label,
		type,
		required: isOn( row.field_required ),
		allowNull: isOn( row.field_allow_null ),
		max: parseMax( row.field_repeater_max ),
		choices: parseChoices( row.field_choices ),
		defaultValue: row.field_default,
		extraOptions: [],
		children: type === 'repeater' ? parsed.nodes : [],
		invalidLines: type === 'repeater' ? parsed.invalidLines : 0,
		origin: {
			kind: 'row',
			index,
			raw: { ...row },
			childrenSig: childrenSignature( type === 'repeater' ? parsed.nodes : [] ),
		},
	};
}

/**
 * Create a new, empty field node.
 *
 * @param {string} type Field type.
 * @return {Object} Node.
 */
export function createFieldNode( type ) {
	return {
		id: createId(),
		name: '',
		label: '',
		type,
		required: false,
		allowNull: false,
		max: 0,
		choices: type === 'select' ? [ { value: 'option_1', label: __( 'Option 1', 'secure-custom-module-builder' ) } ] : [],
		defaultValue: '',
		extraOptions: [],
		children: [],
		invalidLines: 0,
		nameAuto: true,
		origin: null,
	};
}

/**
 * Deep-copy a node as a new field (no origin, new ids).
 *
 * @param {Object} node Node.
 * @return {Object} Copy.
 */
export function cloneNodeAsNew( node ) {
	return {
		...node,
		id: createId(),
		origin: null,
		nameAuto: false,
		choices: node.choices.map( ( choice ) => ( { ...choice } ) ),
		children: node.children.map( cloneNodeAsNew ),
	};
}

/**
 * Build the editable document from a module loaded from the REST API.
 *
 * @param {Object} module Module data.
 * @return {Object} Document.
 */
export function moduleToDocument( module ) {
	return {
		title: module.title,
		status: module.status,
		config: { ...DEFAULT_CONFIG, ...module.config },
		fields: ( module.fields || [] ).map( rowToNode ),
	};
}

/**
 * Build a new, unsaved module document.
 *
 * @return {Object} Document.
 */
export function newDocument() {
	return {
		title: '',
		status: 'draft',
		config: { ...DEFAULT_CONFIG },
		fields: [],
	};
}

/**
 * Serialize a top-level node to a module_fields row payload.
 *
 * @param {Object} node Node.
 * @return {{orig_index:number|null, values:Object}} Row payload.
 */
export function nodeToRow( node ) {
	const values = {
		field_label: node.label,
		field_name: node.name,
		field_type: node.type,
		field_default: node.defaultValue,
		field_choices: serializeChoices( node.choices, '\n' ),
		field_allow_null: node.allowNull ? '1' : '0',
		field_required: node.required ? '1' : '0',
		field_sub_fields: node.type === 'repeater' ? serializeSubFields( node.children ) : '',
		field_repeater_max: node.max > 0 ? String( node.max ) : '',
	};

	const origin = node.origin && node.origin.kind === 'row' ? node.origin : null;

	if ( ! origin ) {
		return { orig_index: null, values };
	}

	const raw = origin.raw;
	const same = {
		field_label: node.label === raw.field_label,
		field_name: node.name === raw.field_name,
		field_type: node.type === ( raw.field_type || 'text' ),
		field_default: node.defaultValue === raw.field_default,
		field_choices: JSON.stringify( node.choices ) === JSON.stringify( parseChoices( raw.field_choices ) ),
		field_allow_null: node.allowNull === isOn( raw.field_allow_null ),
		field_required: node.required === isOn( raw.field_required ),
		field_sub_fields: childrenSignature( node.type === 'repeater' ? node.children : [] ) === origin.childrenSig,
		field_repeater_max: node.max === parseMax( raw.field_repeater_max ),
	};

	ROW_KEYS.forEach( ( key ) => {
		if ( same[ key ] ) {
			values[ key ] = raw[ key ];
		}
	} );

	return { orig_index: origin.index, values };
}

/**
 * Build the REST save payload.
 *
 * @param {Object} doc  Document.
 * @param {Object} code Template code { module_html, module_css, module_js }.
 * @return {Object} Payload.
 */
export function documentToPayload( doc, code ) {
	return {
		title: doc.title,
		status: doc.status,
		config: { ...doc.config },
		template: { ...code },
		fields: doc.fields.map( nodeToRow ),
	};
}

/**
 * Template name of a node as the renderer sees it.
 *
 * @param {Object} node Node.
 * @return {string} Name.
 */
export function templateName( node ) {
	return normalizeFieldName( node.name );
}

/**
 * Validate a document before saving.
 *
 * @param {Object} doc Document.
 * @return {{errors:Array<{id:?string,message:string}>}} Result.
 */
export function validateDocument( doc ) {
	const errors = [];

	if ( ! String( doc.title ).trim() ) {
		errors.push( { id: null, message: __( 'Give the module a name.', 'secure-custom-module-builder' ) } );
	}

	const checkLevel = ( nodes, parentLabel ) => {
		const seen = new Map();

		nodes.forEach( ( node ) => {
			const name = templateName( node );
			const label = node.label || node.name || __( '(untitled field)', 'secure-custom-module-builder' );

			if ( ! name ) {
				errors.push( {
					id: node.id,
					message: sprintf(
						/* translators: %s: field label. */
						__( '"%s" needs a field name.', 'secure-custom-module-builder' ),
						label
					),
				} );
			} else if ( seen.has( name ) ) {
				errors.push( {
					id: node.id,
					message: parentLabel
						? sprintf(
								/* translators: 1: field name, 2: repeater label. */
								__( 'The field name "%1$s" is used twice inside "%2$s".', 'secure-custom-module-builder' ),
								name,
								parentLabel
						  )
						: sprintf(
								/* translators: %s: field name. */
								__( 'The field name "%s" is used twice.', 'secure-custom-module-builder' ),
								name
						  ),
				} );
			} else {
				seen.set( name, node.id );
			}

			if ( node.type === 'repeater' ) {
				checkLevel( node.children, label );
			}
		} );
	};

	checkLevel( doc.fields, '' );

	return { errors };
}
