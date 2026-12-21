/**
 * Field-name and module-key normalization.
 *
 * Mirrors SCMB_Blocks::normalize_template_field_name() and the module key
 * sanitizing in SCMB_Post_Type. See CLAUDE.md: these rules are implemented in
 * several places and must stay in sync.
 */

/**
 * Normalize a field name to lowercase snake_case (final form).
 *
 * @param {string} value Raw name.
 * @return {string} Normalized name.
 */
export function normalizeFieldName( value ) {
	let name = String( value ?? '' ).toLowerCase();
	name = name.replace( /[^a-z0-9_]+/g, '_' );
	name = name.replace( /_+/g, '_' );
	name = name.replace( /^_+|_+$/g, '' );

	if ( name !== '' && ! /^[a-z_]/.test( name ) ) {
		name = 'field_' + name;
	}

	return name;
}

/**
 * Normalize a field name while the user is still typing.
 *
 * Keeps a trailing underscore so "hero_" can become "hero_title".
 *
 * @param {string} value Raw name.
 * @return {string} Partially normalized name.
 */
export function normalizeFieldNameWhileTyping( value ) {
	let name = String( value ?? '' ).toLowerCase();
	name = name.replace( /[^a-z0-9_]+/g, '_' );
	name = name.replace( /_+/g, '_' );
	return name.replace( /^_+/, '' );
}

/**
 * Normalize a module key (lowercase letters, numbers, hyphens).
 *
 * @param {string} value Raw key.
 * @return {string} Normalized key.
 */
export function normalizeModuleKey( value ) {
	let key = String( value ?? '' )
		.normalize( 'NFKD' )
		.replace( /[̀-ͯ]/g, '' )
		.toLowerCase();
	key = key.replace( /[\s_]+/g, '-' );
	key = key.replace( /[^a-z0-9-]/g, '' );
	key = key.replace( /-+/g, '-' );
	return key.replace( /^-+|-+$/g, '' );
}

/**
 * Normalize a module key while typing (keeps a trailing hyphen).
 *
 * @param {string} value Raw key.
 * @return {string} Partially normalized key.
 */
export function normalizeModuleKeyWhileTyping( value ) {
	let key = String( value ?? '' ).toLowerCase();
	key = key.replace( /[\s_]+/g, '-' );
	key = key.replace( /[^a-z0-9-]/g, '' );
	key = key.replace( /-+/g, '-' );
	return key.replace( /^-+/, '' );
}
