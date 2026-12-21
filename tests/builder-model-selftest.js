/**
 * Node-run consistency check for the model against real module data.
 * Not part of the shipped bundle; built separately by the test harness.
 */
import { moduleToDocument, nodeToRow, ROW_KEYS } from '../src/builder/lib/model';
import { parseSubFields, serializeSubFields, childrenSignature, lineSignature } from '../src/builder/lib/dsl';

/**
 * Strip origin so serialization is forced to rebuild every line.
 *
 * @param {Object[]} nodes Nodes.
 * @return {Object[]} Copies.
 */
function forget( nodes ) {
	return nodes.map( ( node ) => ( { ...node, origin: null, children: forget( node.children ) } ) );
}

/**
 * Structure-only signature (ignores origin), for comparing parses.
 *
 * @param {Object[]} nodes Nodes.
 * @return {string} Signature.
 */
function shape( nodes ) {
	return JSON.stringify( nodes.map( ( node ) => [ lineSignature( node ), shape( node.children ) ] ) );
}

export function runSelfTest( modules ) {
	const failures = [];
	let rows = 0;
	let repeaters = 0;

	modules.forEach( ( module ) => {
		const doc = moduleToDocument( module );

		doc.fields.forEach( ( node, index ) => {
			rows += 1;
			const out = nodeToRow( node );
			const raw = module.fields[ index ];

			if ( out.orig_index !== index ) {
				failures.push( `${ module.id } row ${ index }: orig_index ${ out.orig_index }` );
			}

			ROW_KEYS.forEach( ( key ) => {
				if ( out.values[ key ] !== raw[ key ] ) {
					failures.push( `${ module.id } row ${ index } ${ key }: ${ JSON.stringify( out.values[ key ] ) } !== ${ JSON.stringify( raw[ key ] ) }` );
				}
			} );

			if ( node.type === 'repeater' ) {
				repeaters += 1;
				const rebuilt = serializeSubFields( forget( node.children ) );
				const reparsed = parseSubFields( rebuilt ).nodes;

				if ( shape( reparsed ) !== shape( node.children ) ) {
					failures.push( `${ module.id } row ${ index }: forced re-serialize changed structure\n--- raw\n${ raw.field_sub_fields }\n--- rebuilt\n${ rebuilt }` );
				}

				if ( childrenSignature( node.children ) !== node.origin.childrenSig ) {
					failures.push( `${ module.id } row ${ index }: children signature unstable` );
				}
			}
		} );
	} );

	return { modules: modules.length, rows, repeaters, failures };
}
