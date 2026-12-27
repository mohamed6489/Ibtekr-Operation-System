<?php
/**
 * ابتكر — «ابدأ التصميم»: المنتج اللي بيتصمم بيروح لصفحة التصميم، وبيرجع للسلة بتصميمه، ورقم التصميم بيتحفظ على سطر الأوردر.
 * الخطة: docs/superpowers/plans/2026-12-23-design-editor.md (المرحلة 1 — الربط).
 *
 * التركيب: الملف ده في فولدر الـ child theme، وسطر واحد في functions.php بتاعه:
 *     require_once get_stylesheet_directory() . '/ibtekr-design.php';
 * مفيش سر بيتكتب بالإيد: العنوان والسر بييجوا من الـ webhook «ibtekr-ops:…» اللي السيستم مسجّله على الموقع أصلًا.
 * لو السيستم مش مربوط بالموقع، أو مفيش منتجات بتتصمم، الملف مابيغيّرش أي حاجة.
 *
 *  - السعر والمخزون والدفع كلهم من ووكومرس زي ما هم. صفحة التصميم مابتبعتش أي سعر.
 *  - السيرفر هو اللي بيقول التصميم ده بتاع أنهي منتج. اللي جاي في اللينك رقم بيشتغل مرة واحدة بس.
 *  - السيرفر لو ماردّش: صفحات المنتجات والدفع مابتستناهوش، والإضافة للسلة بتقول «جرّب تاني».
 */

defined( 'ABSPATH' ) || exit;

const IBTEKR_DESIGN_SIGN  = 'ibtekr-design.v1';
const IBTEKR_DESIGN_PARAM = 'ibtekr-design';
const IBTEKR_DESIGN_META  = '_ibtekr_design_id';
const IBTEKR_DESIGN_NO    = '_ibtekr_design_no';
const IBTEKR_DESIGN_LIST  = 'ibtekr_design_list';

/** النص بلغة الصفحة. */
function ibtekr_design_t( $ar, $en ) {
	return 'en' === ibtekr_design_lang() ? $en : $ar;
}

function ibtekr_design_lang() {
	$lang = apply_filters( 'wpml_current_language', null );
	if ( ! is_string( $lang ) || '' === $lang ) {
		$lang = determine_locale();
	}
	return 0 === strpos( $lang, 'en' ) ? 'en' : 'ar';
}

/* ------------------------------------------------------------------ السيرفر */

/** عنوان السيرفر والسر: من الـ webhook بتاعنا، أو من wp-config.php على نسخة تجربة. */
function ibtekr_design_api() {
	static $api = null;
	if ( null !== $api ) {
		return $api;
	}
	$api = array();
	if ( defined( 'IBTEKR_DESIGN_API' ) && defined( 'IBTEKR_DESIGN_SECRET' ) ) {
		$api = array( 'url' => IBTEKR_DESIGN_API, 'secret' => IBTEKR_DESIGN_SECRET );
		return $api;
	}
	if ( ! class_exists( 'WC_Data_Store' ) || ! function_exists( 'wc_get_webhook' ) ) {
		return $api;
	}
	foreach ( WC_Data_Store::load( 'webhook' )->get_webhooks_ids( 'active' ) as $id ) {
		$hook = wc_get_webhook( $id );
		if ( ! $hook || 0 !== strpos( (string) $hook->get_name(), 'ibtekr-ops:' ) || '' === (string) $hook->get_secret() ) {
			continue;
		}
		// نسخة تجريبية من الموقع فيها الـ webhooks المنسوخة من الحي كمان: اللي السيرفر بتاعها مش مسموح هناك مابيتاخدش
		if ( function_exists( 'ibtekr_quiet_allowed' ) && ! ibtekr_quiet_allowed( wp_parse_url( (string) $hook->get_delivery_url(), PHP_URL_HOST ) ) ) {
			continue;
		}
		if ( preg_match( '~^(https://[a-z0-9]+\.supabase\.co/functions/v1/)woo-webhook$~', (string) $hook->get_delivery_url(), $m ) ) {
			$api = array( 'url' => $m[1] . 'design', 'secret' => $hook->get_secret() );
			break;
		}
	}
	return $api;
}

/** نداء واحد موقّع. الرد array( code, data )، أو null لو السيرفر ماردّش. */
function ibtekr_design_call( $action, $args = array(), $timeout = 8 ) {
	$api = ibtekr_design_api();
	if ( ! $api ) {
		return null;
	}
	// عنوان الموقع جوه الجسم الموقّع: السيرفر بيرد 403 لو الـ host مش هو الموقع المربوط، فنسخة تانية بنفس السر ماتتكلمش باسمه
	$body = wp_json_encode( array_merge( array( 'action' => $action, 'site' => home_url( '/' ) ), $args ) );
	$time = (string) time();
	$res  = wp_remote_post(
		$api['url'],
		array(
			'timeout'     => $timeout,
			'redirection' => 0,
			'headers'     => array(
				'Content-Type'  => 'application/json',
				'X-Ibtekr-Time' => $time,
				'X-Ibtekr-Sign' => hash_hmac( 'sha256', IBTEKR_DESIGN_SIGN . "\n" . $time . "\n" . $body, $api['secret'] ),
			),
			'body'        => $body,
		)
	);
	if ( is_wp_error( $res ) ) {
		return null;
	}
	$data = json_decode( wp_remote_retrieve_body( $res ), true );
	return array( 'code' => (int) wp_remote_retrieve_response_code( $res ), 'data' => is_array( $data ) ? $data : array() );
}

/** يشغّل حاجة بعد ما الصفحة توصل للزبون، عشان مايستناش السيرفر. */
function ibtekr_design_after( $job ) {
	static $jobs = array();
	if ( ! $jobs ) {
		add_action(
			'shutdown',
			function () use ( &$jobs ) {
				if ( function_exists( 'fastcgi_finish_request' ) ) {
					fastcgi_finish_request();
				} elseif ( function_exists( 'litespeed_finish_request' ) ) {
					litespeed_finish_request();
				}
				foreach ( $jobs as $one ) {
					call_user_func( $one );
				}
			},
			99
		);
	}
	$jobs[] = $job;
}

/* ------------------------------------------------------------------ أنهي منتجات بتتصمم */

function ibtekr_design_refresh() {
	$old = get_option( IBTEKR_DESIGN_LIST );
	$old = is_array( $old ) && isset( $old['page'], $old['ids'] ) ? $old : array( 'page' => '', 'ids' => array() );
	$new = array( 'page' => $old['page'], 'ids' => $old['ids'], 'at' => time() - 9 * MINUTE_IN_SECONDS ); // السيرفر ماردّش: آخر قايمة شغّالة، وبنسأله تاني بعد دقيقة
	$res = ibtekr_design_call( 'products', array(), 4 );
	if ( $res && 200 === $res['code'] && isset( $res['data']['ids'], $res['data']['page'] ) && is_array( $res['data']['ids'] ) ) {
		$new = array( 'page' => esc_url_raw( (string) $res['data']['page'] ), 'ids' => array_values( array_filter( array_map( 'absint', $res['data']['ids'] ) ) ), 'at' => time() );
	} elseif ( $res && 403 === $res['code'] ) {
		// السيرفر رفض عنوان الموقع ده (نسخة تانية بنفس السر): مفيش زرار تصميم خالص، وزرار ووكومرس بيرجع مكانه بدل ما يودّي العميل لصفحة حية
		$new = array( 'page' => '', 'ids' => array(), 'at' => time() );
	}
	update_option( IBTEKR_DESIGN_LIST, $new, true );
	// المنتج اللي اتفتح أو اتقفل للتصميم: صفحته المحفوظة في الكاش (WP Rocket) بتتعمل من جديد بالزرار الصح
	$same = $new['page'] === $old['page'] ? array_intersect( $new['ids'], $old['ids'] ) : array();
	foreach ( array_diff( array_unique( array_merge( $new['ids'], $old['ids'] ) ), $same ) as $id ) {
		clean_post_cache( $id );
	}
	return $new;
}

/** القايمة من الموقع نفسه، وبتتجدد كل 10 دقايق بعد ما الصفحة تتبعت. */
function ibtekr_design_list() {
	static $list = null;
	if ( null !== $list ) {
		return $list;
	}
	$list = get_option( IBTEKR_DESIGN_LIST );
	if ( ! is_array( $list ) || ! isset( $list['at'], $list['ids'], $list['page'] ) ) {
		$list = ibtekr_design_api() ? ibtekr_design_refresh() : array( 'page' => '', 'ids' => array(), 'at' => 0 );
	} elseif ( time() - (int) $list['at'] > 10 * MINUTE_IN_SECONDS && ! get_transient( 'ibtekr_design_busy' ) ) {
		set_transient( 'ibtekr_design_busy', 1, 30 );
		ibtekr_design_after( 'ibtekr_design_refresh' );
	}
	return $list;
}

function ibtekr_design_is( $product_id ) {
	$list = ibtekr_design_list();
	return '' !== $list['page'] && in_array( (int) $product_id, $list['ids'], true );
}

/* ------------------------------------------------------------------ الزرار */

function ibtekr_design_button( $product ) {
	$list = ibtekr_design_list();
	$url  = add_query_arg( array( 'product' => $product->get_id(), 'lang' => ibtekr_design_lang() ), $list['page'] . '/' );
	return sprintf(
		'<a class="button alt elementor-button ibtekr-design-button" data-ibtekr-design href="%s">%s</a>',
		esc_url( $url ),
		esc_html( ibtekr_design_t( 'ابدأ التصميم', 'Start designing' ) )
	);
}

// زرارنا مكان زرار ووكومرس في أي مكان القالب بيرسمه (الصفحة، الشريط الثابت، العرض السريع): كلهم بينادوا نفس القالبين.
//  - منتج بسيط: مكان فورم الإضافة كله (الكمية بتتغيّر في السلة)
//  - منتج بمقاسات أو ألوان: الاختيارات زي ما هي، وزرارنا مكان «أضف للسلة»
function ibtekr_design_swap( $name ) {
	global $product;
	$ours = array( 'single-product/add-to-cart/simple.php', 'single-product/add-to-cart/variation-add-to-cart-button.php' );
	return in_array( $name, $ours, true ) && $product instanceof WC_Product && ibtekr_design_is( $product->get_id() );
}
add_action(
	'woocommerce_before_template_part',
	function ( $name ) {
		if ( ibtekr_design_swap( $name ) ) {
			ob_start();
		}
	},
	0
);
add_action(
	'woocommerce_after_template_part',
	function ( $name ) {
		global $product;
		if ( ! ibtekr_design_swap( $name ) ) {
			return;
		}
		ob_end_clean();
		if ( 'single-product/add-to-cart/simple.php' !== $name ) {
			echo '<div class="woocommerce-variation-add-to-cart variations_button">' . ibtekr_design_button( $product ) . '<input type="hidden" name="variation_id" class="variation_id" value="0" /></div>'; // phpcs:ignore WordPress.Security.EscapeOutput
		} elseif ( $product->is_purchasable() ) {
			echo wc_get_stock_html( $product ); // phpcs:ignore WordPress.Security.EscapeOutput
			echo $product->is_in_stock() ? '<div class="cart ibtekr-design-cart">' . ibtekr_design_button( $product ) . '</div>' : ''; // phpcs:ignore WordPress.Security.EscapeOutput
		}
	},
	PHP_INT_MAX
);
// الاختيار اللي الزبون حدده بيروح مع اللينك (من غير السكريبت ده الزرار شغّال برضه، والاختيار بيتسأل في صفحة التصميم)
add_action(
	'wp_footer',
	function () {
		if ( ! function_exists( 'is_product' ) || ! is_product() || ! ibtekr_design_is( get_queried_object_id() ) ) {
			return;
		}
		// الاختيار اللي الزبون حدده بيروح مع اللينك، والبوب أب (ملف صفحة التصميم) بيفتحها فوق الصفحة. لو الملف ماتحمّلش، الزرار لينك عادي.
		echo '<script nowprocket data-no-optimize="1" data-cfasync="false">document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("[data-ibtekr-design]");if(!a)return;var f=a.closest("form.cart"),v=f&&f.querySelector("[name=variation_id]"),u=new URL(a.href);if(v&&+v.value)u.searchParams.set("variation",v.value);else u.searchParams.delete("variation");a.href=u.toString()},true)</script>' . "\n";
		// العرض كله زي «أضف للسلة»، واللون والخط من إعدادات أزرار Elementor (كلاس elementor-button)
		echo '<style>.ibtekr-design-cart .ibtekr-design-button,.variations_button .ibtekr-design-button{display:flex;align-items:center;justify-content:center;flex:1 1 auto;width:100%;min-height:42px;text-align:center}</style>' . "\n";
		echo '<script src="' . esc_url( ibtekr_design_list()['page'] . '/js/popup.js' ) . '" data-page="' . esc_url( ibtekr_design_list()['page'] ) . '" defer data-cfasync="false" nowprocket data-no-optimize="1"></script>' . "\n";
	}
);
// WP Rocket مابياخدش نسخة من ملف البوب أب على الموقع: الملف بيتقري من صفحة التصميم نفسها، فأي تحديث فيه بيوصل على طول
foreach ( array( 'rocket_exclude_js', 'rocket_minify_excluded_external_js' ) as $ibtekr_design_hook ) {
	add_filter(
		$ibtekr_design_hook,
		function ( $list ) {
			$page = wp_parse_url( ibtekr_design_list()['page'], PHP_URL_HOST );
			return $page ? array_merge( (array) $list, array( $page ) ) : $list;
		}
	);
}
// في القوايم: زرار المنتج بيفتح صفحته، مش بيضيفه على طول
add_filter(
	'woocommerce_product_supports',
	function ( $yes, $feature, $product ) {
		return 'ajax_add_to_cart' === $feature && $yes && ibtekr_design_is( $product->get_id() ) ? false : $yes;
	},
	10,
	3
);
add_filter(
	'woocommerce_product_add_to_cart_url',
	function ( $url, $product ) {
		return ibtekr_design_is( $product->get_id() ) ? $product->get_permalink() : $url;
	},
	10,
	2
);
add_filter(
	'woocommerce_product_add_to_cart_text',
	function ( $text, $product ) {
		return ibtekr_design_is( $product->get_id() ) ? ibtekr_design_t( 'صمّمه بنفسك', 'Design it' ) : $text;
	},
	10,
	2
);

/* ------------------------------------------------------------------ الرجوع بالتصميم للسلة */

function ibtekr_design_back( $notice, $type, $url ) {
	if ( WC()->session && ! WC()->session->has_session() ) {
		WC()->session->set_customer_session_cookie( true );
	}
	if ( $notice ) {
		wc_add_notice( $notice, $type );
	}
	wp_safe_redirect( $url );
	exit;
}

add_action(
	'wp_loaded',
	function () {
		if ( ! isset( $_GET[ IBTEKR_DESIGN_PARAM ] ) || is_admin() || wp_doing_ajax() || ! function_exists( 'WC' ) || ! WC()->cart ) { // phpcs:ignore WordPress.Security.NonceVerification
			return;
		}
		$token = is_string( $_GET[ IBTEKR_DESIGN_PARAM ] ) ? wp_unslash( $_GET[ IBTEKR_DESIGN_PARAM ] ) : ''; // phpcs:ignore
		$here  = remove_query_arg( IBTEKR_DESIGN_PARAM );
		defined( 'DONOTCACHEPAGE' ) || define( 'DONOTCACHEPAGE', true );
		nocache_headers();
		$res = preg_match( '/^[A-Za-z0-9_-]{43}$/', $token ) ? ibtekr_design_call( 'cart_take', array( 'token' => $token ), 10 ) : array( 'code' => 404, 'data' => array() );
		if ( ! $res || $res['code'] >= 500 || 401 === $res['code'] ) {
			ibtekr_design_back( ibtekr_design_t( 'مقدرناش نضيف تصميمك للسلة دلوقتي. التصميم محفوظ، ارجع لصفحته ودوس «أضف للسلة» تاني.', 'We could not add your design to the cart just now. It is saved: go back to it and press “Add to cart” again.' ), 'error', $here );
		}
		if ( 200 !== $res['code'] ) {
			ibtekr_design_back( ibtekr_design_t( 'لينك الإضافة للسلة بيشتغل مرة واحدة. ارجع لتصميمك ودوس «أضف للسلة» تاني.', 'That add-to-cart link works once. Go back to your design and press “Add to cart” again.' ), 'error', $here );
		}
		$design    = isset( $res['data']['design'] ) ? (string) $res['data']['design'] : '';
		$no        = isset( $res['data']['no'] ) ? absint( $res['data']['no'] ) : 0;
		$product   = isset( $res['data']['product'] ) ? wc_get_product( absint( $res['data']['product'] ) ) : null;
		$variation = isset( $res['data']['variation'] ) ? wc_get_product( absint( $res['data']['variation'] ) ) : null;
		if ( '' === $design || ! $product || ! $product->is_purchasable() || ( $variation && $variation->get_parent_id() !== $product->get_id() ) || ( $product->is_type( 'variable' ) && ! $variation ) ) {
			ibtekr_design_back( ibtekr_design_t( 'المنتج ده مش متاح دلوقتي بالاختيارات دي.', 'This product is not available with these options right now.' ), 'error', $here );
		}
		foreach ( WC()->cart->get_cart() as $line ) {
			if ( isset( $line['ibtekr_design']['id'] ) && $line['ibtekr_design']['id'] === $design ) {
				ibtekr_design_back( '', '', wc_get_cart_url() ); // التصميم ده في السلة أصلًا
			}
		}
		$key = WC()->cart->add_to_cart( $product->get_id(), 1, $variation ? $variation->get_id() : 0, $variation ? $variation->get_variation_attributes() : array(), array( 'ibtekr_design' => array( 'id' => $design, 'no' => $no ) ) );
		if ( ! $key ) {
			ibtekr_design_back( '', '', $here ); // ووكومرس نفسه كاتب السبب (خلص من المخزون مثلًا)
		}
		ibtekr_design_back( ibtekr_design_t( 'تصميمك اتضاف للسلة.', 'Your design is in the cart.' ), 'success', wc_get_cart_url() );
	},
	15
);

/* ------------------------------------------------------------------ من غير تصميم مايدخلش السلة */

function ibtekr_design_first() {
	return ibtekr_design_t( 'المنتج ده بيتصمم الأول. افتح صفحته ودوس «ابدأ التصميم».', 'This product is designed first. Open its page and press “Start designing”.' );
}

add_filter(
	'woocommerce_add_to_cart_validation',
	function ( $ok, $product_id, $qty = 1, $variation_id = 0, $variations = array(), $data = array() ) {
		if ( $ok && ibtekr_design_is( $product_id ) && empty( $data['ibtekr_design']['id'] ) ) {
			wc_add_notice( ibtekr_design_first(), 'error' );
			return false;
		}
		return $ok;
	},
	10,
	6
);
add_filter(
	'woocommerce_add_cart_item_data',
	function ( $data, $product_id ) { // أي إضافة من أي إضافة تانية على الموقع
		if ( ibtekr_design_is( $product_id ) && empty( $data['ibtekr_design']['id'] ) ) {
			$refuse = '\\Automattic\\WooCommerce\\StoreApi\\Exceptions\\RouteException'; // سلة الـ blocks بتاخد منه رفض مفهوم (400)
			throw class_exists( $refuse ) ? new $refuse( 'ibtekr_design_first', ibtekr_design_first(), 400 ) : new Exception( ibtekr_design_first() );
		}
		return $data;
	},
	99,
	2
);
add_action(
	'woocommerce_check_cart_items',
	function () { // كان في السلة قبل ما يبقى بيتصمم
		foreach ( WC()->cart->get_cart() as $line ) {
			if ( empty( $line['ibtekr_design']['id'] ) && ibtekr_design_is( $line['product_id'] ) ) {
				wc_add_notice( sprintf( ibtekr_design_t( '«%s» بيتصمم الأول. شيله من السلة وابدأ تصميمك من صفحته.', '“%s” is designed first. Remove it and start your design from its page.' ), $line['data']->get_name() ), 'error' );
				return;
			}
		}
	}
);

/* ------------------------------------------------------------------ في السلة والأوردر */

add_filter(
	'woocommerce_get_item_data',
	function ( $rows, $line ) {
		if ( ! empty( $line['ibtekr_design']['no'] ) ) {
			$rows[] = array( 'key' => ibtekr_design_t( 'تصميمك', 'Your design' ), 'value' => 'D-' . absint( $line['ibtekr_design']['no'] ) );
		}
		return $rows;
	},
	10,
	2
);
add_action(
	'woocommerce_checkout_create_order_line_item',
	function ( $item, $key, $line ) {
		if ( ! empty( $line['ibtekr_design']['id'] ) ) {
			$item->update_meta_data( IBTEKR_DESIGN_META, $line['ibtekr_design']['id'] );
			$item->update_meta_data( IBTEKR_DESIGN_NO, absint( $line['ibtekr_design']['no'] ) );
		}
	},
	10,
	3
);
add_action(
	'woocommerce_order_item_meta_end',
	function ( $item_id, $item ) { // «حسابي» والإيميلات
		$no = absint( $item->get_meta( IBTEKR_DESIGN_NO ) );
		if ( $no ) {
			echo '<p class="ibtekr-design-no">' . esc_html( ibtekr_design_t( 'تصميمك', 'Your design' ) . ': D-' . $no ) . '</p>';
		}
	},
	10,
	2
);
// «اطلب تاني»: نفس التصميم، والسيستم بيعمل له نسخة تتراجع لوحدها
add_filter(
	'woocommerce_order_again_cart_item_data',
	function ( $data, $item ) {
		$design = (string) $item->get_meta( IBTEKR_DESIGN_META );
		if ( '' !== $design ) {
			$data['ibtekr_design'] = array( 'id' => $design, 'no' => absint( $item->get_meta( IBTEKR_DESIGN_NO ) ) );
		}
		return $data;
	},
	10,
	2
);
// الأوردر اتعمل: التصميم بيتقفل على طول، من غير ما الزبون يستنى (والـ webhook بيقفله برضه لو النداء ده ماوصلش)
function ibtekr_design_lock( $order ) {
	$designs = array();
	foreach ( $order->get_items() as $item ) {
		$design = (string) $item->get_meta( IBTEKR_DESIGN_META );
		if ( '' !== $design ) {
			$designs[] = $design;
		}
	}
	if ( $designs ) {
		$id = $order->get_id();
		ibtekr_design_after(
			function () use ( $designs, $id ) {
				ibtekr_design_call( 'lock', array( 'order' => $id, 'designs' => $designs ), 5 );
			}
		);
	}
}
add_action( 'woocommerce_checkout_order_created', 'ibtekr_design_lock' );
add_action( 'woocommerce_store_api_checkout_order_processed', 'ibtekr_design_lock' );
