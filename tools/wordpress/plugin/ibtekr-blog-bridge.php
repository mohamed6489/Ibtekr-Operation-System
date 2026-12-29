<?php
/**
 * Plugin Name: Ibtekr — Blog bridge
 * Description: بيوصّل سيستم ابتكر بمدونة الموقع: المقال بنسختين عربي وإنجليزي مترابطتين، وأقسام المدونة. بيشتغل لما السيستم يطلب منه بس.
 * Version: 1.1.0
 * Author: Ibtekr
 */
if (!defined('ABSPATH')) {
    exit;
}
// الملف نفسه لو متركّب في mu-plugins بيتحمّل الأول، فالنسخة دي بتسكت: تركيبه مرتين مايوقّعش الموقع
if (!defined('IB_BRIDGE_VER')) {
    require __DIR__ . '/inc/bridge.php';
}
