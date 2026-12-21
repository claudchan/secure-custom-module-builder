/**
 * Decorative dashicon.
 *
 * @param {Object} props
 * @param {string} props.icon      Dashicon name without the "dashicons-" prefix.
 * @param {string} props.className Extra class.
 */
export default function Dashicon( { icon, className = '' } ) {
	const safe = String( icon || 'admin-generic' ).replace( /[^a-z0-9-]/g, '' );

	return <span className={ `dashicons dashicons-${ safe } ${ className }`.trim() } aria-hidden="true" />;
}
