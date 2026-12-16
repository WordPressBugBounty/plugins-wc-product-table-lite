jQuery(function ($) {
  var cart_button_selector =
    ".wcpt-button-cart_ajax, .wcpt-button-cart_redirect, .wcpt-button-cart_refresh, .wcpt-button-cart_checkout";

  // local cache
  window.wcpt_cache = {
    data: {},
    remove: function (url) {
      delete window.wcpt_cache.data[url];
    },
    exist: function (url) {
      return (
        window.wcpt_cache.data.hasOwnProperty(url) &&
        window.wcpt_cache.data[url] !== null
      );
    },
    get: function (url) {
      return window.wcpt_cache.data[url];
    },
    set: function (url, cachedData, callback) {
      window.wcpt_cache.remove(url);
      window.wcpt_cache.data[url] = cachedData;
      if ($.isFunction(callback)) callback(cachedData);
    },
  };

  window.wcpt_product_form = {}; // product form cache

  // A container is real when this request printed its token, or a parent still
  // has that token. Cached table HTML keeps the token from the request that
  // built it, so it will not match. That HTML still contains the plugin's
  // style block or an icon svg. A select or input in a post is not enough:
  // an editor can save those, and they are not proof of a printed table.
  function wcpt_is_real_container($el) {
    var token =
      typeof wcpt_params !== "undefined" && wcpt_params.init_token
        ? String(wcpt_params.init_token)
        : "";

    if (!$el || !$el.length) {
      return false;
    }

    if (
      token &&
      String($el.attr("data-wcpt-init") || "") === token
    ) {
      return true;
    }

    if (
      token &&
      $el.parents("[data-wcpt-init]").filter(function () {
        return String($(this).attr("data-wcpt-init") || "") === token;
      }).length
    ) {
      return true;
    }

    return (
      $el.find("style, svg").filter(function () {
        return $(this).closest(".wcpt").get(0) === $el.get(0);
      }).length > 0
    );
  }

  function get_device() {
    // device
    var device = "laptop"; // default

    if ($(window).width() <= wcpt_params.breakpoints.phone) {
      device = "phone";
    } else if ($(window).width() <= wcpt_params.breakpoints.tablet) {
      device = "tablet";
    }

    // The server cannot see the viewport. Keep the last one in a cookie so a
    // reload at this width is rendered from that device's cache. Always
    // overwrite when the value changes — indexOf("wcpt_device=phone") can miss
    // an existing laptop/tablet cookie and leave PHP painting the wrong device.
    var cookie_match = document.cookie.match(/(?:^|;\s*)wcpt_device=([^;]*)/);
    var cookie_device = cookie_match ? decodeURIComponent(cookie_match[1]) : "";
    if (cookie_device !== device) {
      document.cookie =
        "wcpt_device=" + device + ";path=/;max-age=31536000;SameSite=Lax";
    }

    return device;
  }

  function get_child_row_device_runtime_config(sc_attrs, layoutMap, device) {
    var raw_child_columns = {};
    ["laptop", "tablet", "phone"].forEach(function (dev) {
      var raw = sc_attrs && sc_attrs[dev + "_child_row_columns"];
      raw_child_columns[dev] = raw ? String(raw).trim() : "";
    });

    var has_columns = {};
    ["laptop", "tablet", "phone"].forEach(function (dev) {
      has_columns[dev] = get_layout_source_for_device(layoutMap, dev) === dev;
    });

    var parent_of = {
      phone: "tablet",
      tablet: "laptop",
      laptop: null,
    };

    var parent_row_device = null;
    var cursor = device;
    while (cursor !== null) {
      if (has_columns[cursor]) {
        parent_row_device = cursor;
        break;
      }
      cursor = parent_of[cursor];
    }

    var settings_source = null;
    if (raw_child_columns[device]) {
      settings_source = device;
    } else if (has_columns[device]) {
      settings_source = null;
    } else if (device === "phone" && raw_child_columns.tablet) {
      // Keep parity with PHP: phone may inherit tablet child-row columns
      // only when phone has no dedicated layout columns.
      settings_source = "tablet";
    }

    var trigger_position = device === "phone" ? "right" : "left";
    if (sc_attrs && sc_attrs[device + "_child_row_trigger_position"]) {
      trigger_position = sc_attrs[device + "_child_row_trigger_position"];
    }

    return {
      enabled: !!(settings_source && parent_row_device),
      parent_row_device: parent_row_device,
      settings_source: settings_source,
      trigger_position: trigger_position,
      source_columns_raw: settings_source
        ? raw_child_columns[settings_source]
        : "",
    };
  }

  function child_row_device_signature(sc_attrs, layoutMap, device) {
    var cfg = get_child_row_device_runtime_config(sc_attrs, layoutMap, device);
    return [
      cfg.enabled ? "1" : "0",
      cfg.parent_row_device || "",
      cfg.settings_source || "",
      cfg.trigger_position || "",
      cfg.source_columns_raw || "",
    ].join("|");
  }

  function should_refetch_for_child_row_switch(
    $container,
    sc_attrs,
    layoutMap,
    current_device,
    desired_device,
  ) {
    if (wcpt_is_module_disabled("child-row", $container)) {
      return false;
    }

    var current_signature = child_row_device_signature(
      sc_attrs,
      layoutMap,
      current_device,
    );
    var desired_signature = child_row_device_signature(
      sc_attrs,
      layoutMap,
      desired_device,
    );

    return current_signature !== desired_signature;
  }

  // html entity encode
  function htmlentity(string) {
    return string.replace(/[\u00A0-\u9999<>\&]/gim, function (i) {
      return "&#" + i.charCodeAt(0) + ";";
    });
  }

  // layout handler
  $("body").on("wcpt_layout", ".wcpt", function layout(e, data) {
    var $wcpt = $(this),
      $wrap = $wcpt.find(".wcpt-table-scroll-wrapper").first(),
      id = $wcpt.attr("data-wcpt-table-id"),
      sc_attrs = wcpt_util.get_sc_attrs($wcpt);

    // Single device wrapper: if the initially rendered device doesn't match the
    // current breakpoint, replace content with loader and fetch correct device.
    // (We reuse the existing loader-icon → device_switch flow below.)
    if ($wrap.length && !$wcpt.hasClass("wcpt-loading")) {
      var desired_device = get_device();
      var current_device = wcpt_get_device_2($wcpt);
      var layout_map = get_column_layout_source_map($wcpt);
      var desired_src = get_layout_source_for_device(
        layout_map,
        desired_device,
      );
      var current_src = get_layout_source_for_device(
        layout_map,
        current_device,
      );
      var is_same_layout_source =
        desired_src && current_src && desired_src === current_src;
      var should_refetch_for_child_row = should_refetch_for_child_row_switch(
        $wcpt,
        sc_attrs,
        layout_map,
        current_device,
        desired_device,
      );

      if (
        desired_device &&
        current_device &&
        desired_device !== current_device &&
        !$(">.wcpt-device-view-loading-icon", $wrap).length
      ) {
        var $outer = $wrap.closest(".wcpt-table-scroll-wrapper-outer");
        var settled_device = $wcpt.data("wcptDeviceSettled");

        // Viewport changed since the last successful switch — allow a new one.
        if (settled_device && settled_device !== desired_device) {
          $wcpt.removeData("wcptDeviceSettled");
          settled_device = null;
        }

        // Already finished a device_switch for this viewport. Forcing the class
        // avoids layout → AJAX → after_every_load → layout infinite recursion
        // when a response (or cache) still reports a different device.
        if (settled_device === desired_device) {
          if ($outer.length) {
            $outer
              .removeClass(
                "wcpt-device-laptop wcpt-device-tablet wcpt-device-phone",
              )
              .addClass("wcpt-device-" + desired_device);
          }
        } else if (is_same_layout_source && !should_refetch_for_child_row) {
          // If both devices share the same effective column layout, we can usually
          // skip a server fetch. Exception: child-row markup can still differ by
          // device (enabled state, trigger side, source columns), so refetch when
          // child-row signatures differ.
          if ($outer.length) {
            $outer
              .removeClass("wcpt-device-" + current_device)
              .addClass("wcpt-device-" + desired_device);
          }
          // Do not return: allow freeze-table, sidebar conversion, etc. to run.
        } else {
          // Only show loader + trigger device_switch when effective column
          // layout differs (i.e. we truly need a fresh device markup).
          if ($outer.length) {
            $outer
              .removeClass("wcpt-device-" + current_device)
              .addClass("wcpt-device-" + desired_device);
          }

          // Device-switch returns before sidebar→header conversion. Close open
          // laptop/sidebar menus so absolute dropdowns do not stack on phone
          // while the table shows the loader.
          $(
            ".wcpt-navigation .wcpt-filter.wcpt-open, .wcpt-navigation .wcpt-dropdown.wcpt-open, .wcpt-navigation .wcpt-filter-open",
            $wcpt,
          )
            .not(".wcpt-nav-modal *")
            .removeClass("wcpt-open wcpt-filter-open");

          $wrap.html(
            '<span class="wcpt-icon wcpt-icon-loader wcpt-device-view-loading-icon">' +
              '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-loader">' +
              '<line x1="12" y1="2" x2="12" y2="6"></line>' +
              '<line x1="12" y1="18" x2="12" y2="22"></line>' +
              '<line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line>' +
              '<line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line>' +
              '<line x1="2" y1="12" x2="6" y2="12"></line>' +
              '<line x1="18" y1="12" x2="22" y2="12"></line>' +
              '<line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line>' +
              '<line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line>' +
              "</svg>" +
              "</span>",
          );
        }
      }
    }

    if ($(">.wcpt-device-view-loading-icon", $wrap).length) {
      // Resize and the first layout pass both reach this while the loader is
      // up. A second request loses the cache build slot and comes back as
      // "cache is busy", and the first response is then ignored.
      if ($wcpt.data("wcptDeviceSwitchInFlight")) {
        return;
      }
      $wcpt.data("wcptDeviceSwitchInFlight", 1);

      var url = window.location.href,
        hash = window.location.hash,
        query_exists = url.indexOf("?") !== -1,
        query = "",
        device = get_device();

      if (hash) {
        url = url.replace(hash, "");
      }

      if (query_exists) {
        var replace = "&*" + id + "_device=(laptop|phone|tablet)";
        re = new RegExp(replace, "gm");

        url = (url.replace(re, "") + "&" + id + "_device=" + device).replace(
          "?&",
          "?",
        );
      } else if (wcpt_util.url_update_enabled(sc_attrs)) {
        url = url + "?" + id + "_device=" + device;
      }

      if (hash) {
        url = url + hash;
      }

      // archive oveerride + compatible nav filter plugin = requires page refresh
      if ($wcpt.attr("data-wcpt-sc-attrs").indexOf("_only_loop") !== -1) {
        window.location = url;
        return;
      }

      query = url.substr(url.indexOf("?") + 1);

      if (hash) {
        query = query.replace(hash, "");
      }

      attempt_ajax($wcpt, query, false, "device_switch");

      return; // layout on AJAX response
    }

    // freeze tables — only when at least one device asks for freeze chrome
    // (columns, heading, grab-and-scroll, or forced table width). Overflow
    // alone uses .wcpt-table-scroll-wrapper-outer; do not wrap for that.
    if (!wcpt_is_module_disabled("freeze-table", $wcpt)) {
      if (!wcpt_util.get_freeze_table($wcpt)) {
        var options = { breakpoint: {} },
          $table = $(".wcpt-table", $wcpt),
          any_freeze_feature = false;

        ["laptop", "tablet", "phone"].forEach((device) => {
          var freeze_left_columns = sc_attrs[`${device}_freeze_left`],
            freeze_right_columns = sc_attrs[`${device}_freeze_right`],
            freeze_heading = sc_attrs[`${device}_freeze_heading`],
            freeze_heading_offset = sc_attrs[`${device}_freeze_heading_offset`]
              ? sc_attrs[`${device}_freeze_heading_offset`]
              : sc_attrs[`${device}_scroll_offset`],
            grab_and_scroll = sc_attrs.grab_and_scroll,
            table_width = sc_attrs[`${device}_table_width`],
            breakpoint_settings = {
              // columns
              left: freeze_left_columns ? parseInt(freeze_left_columns) : 0,
              right: freeze_right_columns ? parseInt(freeze_right_columns) : 0,

              // heading
              // -- toggle
              heading: !!(freeze_heading && freeze_heading !== "false"),
              // -- offset
              offset: freeze_heading_offset ? freeze_heading_offset : 0,

              // grab and scroll
              grab_and_scroll: !!grab_and_scroll,

              // table width
              tableWidth: !table_width ? false : table_width,
            };

          if (
            breakpoint_settings.left ||
            breakpoint_settings.right ||
            breakpoint_settings.heading ||
            breakpoint_settings.grab_and_scroll ||
            breakpoint_settings.tableWidth
          ) {
            any_freeze_feature = true;
          }

          if (device == "laptop") {
            $.extend(options, breakpoint_settings);
          } else {
            options.breakpoint[wcpt_params.breakpoints[device]] =
              breakpoint_settings;
          }
        });

        if (any_freeze_feature) {
          $table.freezeTable(options, data.source);
        }
      }
    }

    // convert sidebar to header
    var device = get_device(),
      $sidebar = $(".wcpt-left-sidebar, .wcpt-was-left-sidebar", $wcpt).not(
        ".wcpt-nav-modal .wcpt-navigation",
      ),
      // Reveal overlay is laptop/tablet only — on phone use normal responsive flatten
      has_reveal_sidebar =
        device !== "phone" &&
        !!$wcpt.find(".wcpt-header .wcpt-reveal-sidebar").length;

    // Reveal-sidebar keeps the left panel as an overlay — do not flatten it
    // into the header strip on tablet (that would also surface duplicates).
    if (has_reveal_sidebar) {
      if ($sidebar.hasClass("wcpt-was-left-sidebar")) {
        $sidebar
          .removeClass("wcpt-header wcpt-was-left-sidebar")
          .addClass("wcpt-left-sidebar");
      }
    } else if (
      device == "laptop" &&
      $sidebar.hasClass("wcpt-was-left-sidebar")
    ) {
      $sidebar
        .removeClass("wcpt-header wcpt-was-left-sidebar")
        .addClass("wcpt-left-sidebar");
    } else if (
      device != "laptop" &&
      !$sidebar.hasClass("wcpt-was-left-sidebar")
    ) {
      // tablet / phone
      $sidebar
        .removeClass("wcpt-left-sidebar")
        .addClass("wcpt-header wcpt-was-left-sidebar");
    }

    // close open dropdowns, except checkbox menus this AJAX refresh must keep open
    var keepOpenState = $wcpt.data("wcpt_keep_open_filters"),
      keepOpenKeys = keepOpenState && keepOpenState.keys;

    function should_keep_filter_open($el) {
      var key;
      if (!keepOpenKeys) {
        return false;
      }
      key = get_nav_filter_dedupe_key($el);
      return !!(key && keepOpenKeys[key]);
    }

    $(".wcpt-was-left-sidebar .wcpt-dropdown", $wcpt).each(function () {
      var $el = $(this);
      // Flattened sidebar accordions are closed header menus. The PHP
      // sidebar markup opens every one of them; keep-open must not put
      // that default state back on the phone/tablet strip. The menu the
      // visitor actually had open stays open.
      if (should_keep_filter_open($el)) {
        return;
      }
      if (
        $el.hasClass("wcpt-combobox") &&
        $el.hasClass("wcpt-open") &&
        $el.find('input[type="checkbox"]').length
      ) {
        return;
      }
      $el.removeClass("wcpt-open wcpt-filter-open");
    });
    // Button rows are not dropdowns, so the line above misses them.
    $(".wcpt-was-left-sidebar .wcpt-options-as-buttons", $wcpt).each(
      function () {
        var $el = $(this);
        if (!should_keep_filter_open($el)) {
          $el.removeClass("wcpt-open wcpt-filter-open");
        }
      },
    );

    // Combobox in sidebar keeps its menu closed on load; selection shows in the trigger.
    // Checkbox menus stay open across navigation updates, same as in the header.
    $(".wcpt-left-sidebar .wcpt-combobox", $wcpt).each(function () {
      var $el = $(this);
      if (should_keep_filter_open($el)) {
        return;
      }
      if (
        $el.hasClass("wcpt-open") &&
        $el.find('input[type="checkbox"]').length
      ) {
        return;
      }
      $el.removeClass("wcpt-open wcpt-filter-open");
    });
    $(".wcpt-left-sidebar .wcpt-combobox.wcpt-open", $wcpt).each(function () {
      fix_tooltip_position($(this));
    });

    // Hide duplicate filters when header + sidebar are flattened together
    hide_responsive_duplicate_nav_filters($wcpt);

    // Move laptop Search inputs into the responsive Search slot on phone/tablet
    place_responsive_searches($wcpt);

    // checkboxes
    var $table = wcpt_get_container_original_table($wcpt);

    if (
      $table.data("wcpt_checked_rows") &&
      $table.data("wcpt_checked_rows").length
    ) {
      var $rows = $(".wcpt-row", $table);

      $rows.each(function () {
        var $this = $(this),
          state = !!$this.data("wcpt_checked");

        $this.trigger("_wcpt_checkbox_change", state);
      });
    }

    // dropdown direction in single justified navigation header row
    var $dropdown = $(
      ".wcpt-filter-row.wcpt-ratio-flex_justified .wcpt-dropdown",
      $wcpt,
    );

    $dropdown.each(function () {
      var $this = $(this),
        $nav_row = $this.closest(".wcpt-filter-row"),
        thisOffset = $this.offset().left,
        navRowWidth = $nav_row.width(),
        navRowOffset = $nav_row.offset().left,
        relativePosition = thisOffset - navRowOffset;

      if (relativePosition > navRowWidth / 2) {
        $this.addClass("wcpt-dropdown-open-left");
      }
    });
  });

  // resize
  var resize_timer,
    throttle = 250,
    window_width;

  // throttled window resize event listener
  $(window).on("resize", window_resize);

  function window_resize(e) {
    var new_window_width = window.innerWidth;
    if (new_window_width != window_width) {
      window_width = new_window_width;
      clearTimeout(resize_timer);
      resize_timer = setTimeout(function () {
        trigger_layout("resize");
        recent_orientationchange = false;
      }, throttle);
    }
  }

  function trigger_layout(source) {
    $(".wcpt").trigger("wcpt_layout", { source: source });
  }

  // every load - ajax or page load, needs this
  function init_row_widgets($new_rows) {
    if (!$new_rows || !$new_rows.length) {
      return;
    }

    $(".cart", $new_rows).each(function () {
      var $this__form = $(this);

      if ($this__form.hasClass("variations_form")) {
        $this__form.wc_variation_form();
      }

      if (typeof WC_PAO === "object") {
        new WC_PAO.Form($this__form);
      } else {
        if ($.fn.init_addon_totals) {
          $this__form.init_addon_totals();
        }
        if (typeof wcPaoInitAddonTotals === "object") {
          wcPaoInitAddonTotals.init($this__form);
        }
      }

      $this__form.attr("action", window.location.href);
    });

    if (typeof wcpt_wc_mc_init_cart !== "undefined") {
      $(".cart", $new_rows).each(wcpt_wc_mc_init_cart);

      $(".wc-measurement-price-calculator-input-help", $new_rows).tipTip({
        attribute: "title",
        defaultPosition: "left",
      });
    }

    if (typeof wcpt_sfsi_init !== "undefined") {
      wcpt_sfsi_init();
    }

    prep_variation_options($new_rows);

    if (typeof wooscpGetCookie == "function" && typeof wooscpVars == "object") {
      var compare_items__string = wooscpGetCookie(
        "wooscp_products_" + wooscpVars.user_id,
      );
      if (compare_items__string) {
        compare_items__string.split(",").forEach(function (item) {
          $(".wooscp-btn-" + item, $new_rows).each(function () {
            var $this = $(this);
            $this.addClass("wooscp-btn-added");
            $this.text(wooscpVars.button_text_added);
          });
        });
      }
    }
  }

  window.wcpt_park_fast_rows = function ($container) {
    if (
      !$container ||
      !$container.length ||
      $container.attr("data-wcpt-fast-filters") !== "1"
    ) {
      return;
    }

    var length = parseInt($container.attr("data-wcpt-fast-page-length"), 10);
    if (!(length > 0)) {
      return;
    }

    var $table = $container
      .find(".wcpt-table")
      .not(".frzTbl-clone-table")
      .first();
    var $tbody = $table.children("tbody").first();
    if (!$tbody.length) {
      return;
    }

    var $parents = $tbody.children("tr.wcpt-row").not(".wcpt-child-row");
    if ($parents.length <= length) {
      return;
    }

    var $holder = $container.data("wcptFastPark");
    if (!$holder || !$holder.length) {
      $holder = $("<div></div>");
      $container.data("wcptFastPark", $holder);
    }

    $parents.slice(length).each(function () {
      var $row = $(this);
      var $child = $row.next("tr.wcpt-child-row");
      $holder.append($row);
      if ($child.length) {
        $holder.append($child);
      }
    });
  };

  window.wcpt_init_new_rows = function ($container) {
    var $new_rows = wcpt_util.get_uninit_rows($container, true);
    if (!$new_rows || !$new_rows.length) {
      return;
    }

    init_row_widgets($new_rows);
    $new_rows
      .filter(".wcpt-child-row:not(.wcpt-child-row--init)")
      .trigger("wcpt_init_child_row")
      .addClass("wcpt-child-row--init");
    $new_rows.addClass("wcpt-row--init");
  };

  function after_every_load($container) {
    // Fast tables print one page. If a response still contains the rest, detach
    // those rows before cart, variation, and child-row setup runs on them.
    if (window.wcpt_park_fast_rows) {
      window.wcpt_park_fast_rows($container);
    }

    // cache new rows
    var $new_rows = wcpt_util.get_uninit_rows($container, true);

    // cache sc attrs
    var sc_attrs = wcpt_util.get_sc_attrs($container, true);

    // sortable column headings
    // -- enable handler
    wcpt_util.run_once_on_container(
      $container,
      "wcpt_sortable_headings_init",
      function ($container) {
        $container.on(
          "click.wcpt_sort_by_column_headings",
          ".wcpt-heading.wcpt-sortable",
          window.wcpt_column_heading_sort_handler,
        );
      },
    );
    // -- add wcpt-sortable class
    $(".wcpt-heading", $container).each(function () {
      var $this = $(this);
      if ($this.find(".wcpt-sorting-icon").length) {
        $this.addClass("wcpt-sortable");
      }
    });

    // snapshot / restore hooks (before prep resets variation + qty UI)
    $container.trigger("wcpt_before_every_load");

    init_row_widgets($new_rows);

    // checkbox
    // -- add heading cb
    var $tables = wcpt_get_container_tables($container);

    $tables.each(function () {
      var $table = $(this),
        $heading_row = wcpt_get_table_element(
          ".wcpt-heading-row",
          $table,
        ).last(),
        $cb = wcpt_get_table_element(
          ".wcpt-cart-checkbox[data-wcpt-heading-enabled]",
          $table,
        ),
        col_index = [];

      $cb.each(function () {
        var $this = $(this),
          _col_index = $this.closest(".wcpt-cell").index();

        if (-1 == col_index.indexOf(_col_index)) {
          col_index.push(_col_index);
        }
      });

      $.each(col_index, function (key, index) {
        var $heading = $("th", $heading_row).eq(index),
          $heading_cb;
        $heading_row.removeClass("wcpt-hide"); // in case it was disabled: had no elements
        if (!$(".wcpt-cart-checkbox-heading", $heading).length) {
          $heading.prepend(
            '<input type="checkbox" class="wcpt-cart-checkbox-heading" />',
          );
        }

        $heading_cb = $(".wcpt-cart-checkbox-heading", $heading);
        $cb
          .filter(function () {
            return $(this).closest(".wcpt-cell").index() === index;
          })
          .first()
          .each(function () {
            var $source = $(this),
              size = $source.attr("data-wcpt-checkbox-size"),
              color = $source.attr("data-wcpt-checkbox-color");

            if (size) {
              $heading_cb.css({ width: size, height: size });
            }
            if (color) {
              $heading_cb.css("accent-color", color);
            }
          });
      });
    });

    // background color
    if (sc_attrs.checked_row_background_color) {
      $("style", $container)
        .first()
        .append(
          "#" +
            $container.attr("id") +
            " .wcpt-row--checked .wcpt-cell, #" +
            $container.attr("id") +
            " .wcpt-row--checked + .wcpt-child-row   {background: " +
            sc_attrs.checked_row_background_color +
            "! important;}",
        );
    }

    // multirange
    $(".wcpt-range-slider", $container).each(function () {
      wcpt__multirange(this);
    });

    $(".wcpt-range-input-min", $container).each(function () {
      var $this = $(this),
        val = $this.val(),
        min = parseFloat($this.attr("min"));

      if (val < min) {
        $this.val(min);
      }
    });

    $(".wcpt-range-input-max", $container).each(function () {
      var $this = $(this),
        val = parseFloat($this.val()),
        max = $this.attr("max");

      if (val > max) {
        $this.val(max);
      }
    });

    // @TODO: optimize for infinite scroll

    // #start

    // -- nav filter feedback
    nav_filter_feedback($container.find(".wcpt-navigation"));

    // -- sonaar integration
    sonaar_player_auto_status();

    // -- hide empty columns
    hide_empty_columns($container);

    // -- initialize wp media player
    if (window.wp && window.wp.mediaelement) {
      window.wp.mediaelement.initialize();
    }

    // #end

    // url update — url_update / disable_url_update (string "false" etc. respected)
    if (wcpt_util.url_update_enabled(sc_attrs)) {
      wcpt_util.update_url(
        $container.attr("data-wcpt-query-string"),
        $container,
      );
    }

    // trigger after load event
    $container.trigger("wcpt_after_every_load").trigger("wcpt_after_ajax");

    // register init rows
    $new_rows.addClass("wcpt-row--init");

    // trigger cart and its view
    if (window.wcpt_cart_result_cache) {
      wcpt_cart({
        payload: {
          use_cache: true,
        },
      });
    }

    // layout
    $container.trigger("wcpt_layout", { source: "after_every_load" });

    // Re-open checkbox dropdown/combobox menus that stayed open during AJAX
    // (layout may close sidebar comboboxes — restore after that).
    restore_keep_open_filters($container);
  }

  function wcpt_get_container_tables($container) {
    return wcpt_get_shell_element(
      ".wcpt-table:not(.frzTbl-clone-table)",
      ".wcpt",
      $container,
    );
  }

  function wcpt_get_table_element(element_selector, $table) {
    return wcpt_get_shell_element(
      element_selector,
      ".wcpt-table:not(.frzTbl-clone-table)",
      $table,
    );
  }

  function wcpt_get_shell_element(element_selector, shell_selector, $shell) {
    return $(element_selector, $shell).filter(function () {
      var $this = $(this);
      return $this.closest(shell_selector).is($shell);
    });
  }

  // hide empty columns
  function hide_empty_columns($container) {
    var sc_attrs = get_sc_attrs($container);

    if (!sc_attrs.hide_empty_columns) {
      return;
    }

    var $table = wcpt_get_container_original_table($container);

    $(".wcpt-cell", $table).removeClass("wcpt-hide");
    $(".wcpt-heading", $table).removeClass("wcpt-hide");
    $(".wcpt-child-row__element", $table).removeClass("wcpt-hide");

    var column_indexes = [];
    $table
      .find(".wcpt-row:not(.wcpt-child-row)")
      .first()
      .find(".wcpt-cell")
      .each(function () {
        var col_index = $(this).attr("data-wcpt-column-index");
        if (typeof col_index !== "undefined") {
          column_indexes.push(col_index);
        }
      });

    column_indexes.forEach(function (col_index) {
      var $cells = $table.find(
        '.wcpt-cell[data-wcpt-column-index="' + col_index + '"]',
      );

      if ($cells.length && $cells.filter(":empty").length === $cells.length) {
        $cells
          .add(
            $table.find(
              '.wcpt-heading[data-wcpt-column-index="' + col_index + '"]',
            ),
          )
          .add($table.find(".wcpt-child-row__element--column-" + col_index))
          .addClass("wcpt-hide");
      }
    });

    // Child rows: hide elements with no cell content (headings alone don't count).
    $table.find(".wcpt-child-row__element").each(function () {
      var $element = $(this);

      if (wcpt_child_row_element_content_is_empty($element)) {
        $element.addClass("wcpt-hide");
      }
    });
  }

  function wcpt_child_row_element_content_is_empty($element) {
    var $content = $element.find(".wcpt-child-row__element__content");

    if ($.trim($content.text())) {
      return false;
    }

    return !$content.find(
      "img, svg, video, iframe, input, button, select, textarea, table, ul, ol",
    ).length;
  }

  // lazy load
  function lazy_load_start() {
    if (!window.wcpt_lazy_loaded) {
      $(".wcpt-lazy-load").each(function () {
        var $this = $(this),
          table_id,
          query;

        if (!wcpt_is_real_container($this)) {
          return;
        }

        table_id = $this.attr("data-wcpt-table-id");
        // Prefer data-wcpt-query-string (set by wcpt_get_container_attributes).
        // Fall back to legacy data-wcpt-query for older markup.
        query =
          $this.attr("data-wcpt-query-string") ||
          $this.attr("data-wcpt-query") ||
          "";

        if (query.charAt(0) === "?") {
          query = query.substring(1);
        }

        $this
          .addClass("wcpt wcpt-" + table_id)
          .removeClass("wcpt-lazy-load")
          .attr("id", "wcpt-" + table_id);
        window.wcpt_attempt_ajax($this, query, false, "lazy_load");
      });
      window.wcpt_lazy_loaded = true;
    }
  }

  // get rows including freeze
  function get_product_rows($elm) {
    var $row = $elm.closest(".wcpt-row"),
      product_id = $row.attr("data-wcpt-product-id"),
      variation_id = $row.attr("data-wcpt-variation-id"),
      $scroll_wrapper = $elm.closest(".wcpt-table-scroll-wrapper-outer"),
      row_selector;

    if (variation_id) {
      row_selector =
        '[data-wcpt-variation-id="' +
        variation_id +
        '"].wcpt-row.wcpt-product-type-variation';
    } else {
      row_selector =
        '[data-wcpt-product-id="' +
        product_id +
        '"].wcpt-row:not(.wcpt-product-type-variation)';
    }

    // A row that is not on the page yet has no frozen copies. Updating the
    // document from here would miss it and restyle a different table that
    // happens to sell the same product.
    if ($row.length && !$.contains(document.documentElement, $row[0])) {
      return $row;
    }

    if ($scroll_wrapper && $scroll_wrapper.length) {
      return $scroll_wrapper.find(row_selector);
    }

    return $(row_selector);
  }

  // Price and stock wording is stored once per table. Searching the whole
  // page for it, once per variable product, is what makes paging feel late.
  function table_template_html($from, elementId, keyAttr, key) {
    var $container = $from.closest(".wcpt");
    if (!$container.length) {
      $container = $(document.body);
    }

    var cache = $container.data("wcptTplCache");
    if (!cache) {
      cache = {};
      $container.data("wcptTplCache", cache);
    }

    var cacheKey = elementId + "\n" + keyAttr + "\n" + key;
    if (Object.prototype.hasOwnProperty.call(cache, cacheKey)) {
      return cache[cacheKey];
    }

    cache[cacheKey] = $container
      .find(
        '[data-wcpt-element-id="' +
          elementId +
          '"][' +
          keyAttr +
          '="' +
          key +
          '"]',
      )
      .first()
      .html();

    return cache[cacheKey];
  }

  // button click listener
  $("body").on("click", ".wcpt-button", button_click_handler);

  function button_click_handler(e) {
    var $button = $(this),
      link_code = $button.attr("data-wcpt-link-code"),
      $product_rows = get_product_rows($button),
      product_id = $product_rows.attr("data-wcpt-product-id"),
      is_variable = $product_rows.hasClass("wcpt-product-type-variable"),
      complete_match = $product_rows.data("wcpt_complete_match"),
      is_variation = $product_rows.hasClass("wcpt-product-type-variation"),
      is_composite = $product_rows.hasClass("wcpt-product-type-composite"),
      is_bundle = $product_rows.hasClass("wcpt-product-type-woosb"),
      has_addons = $product_rows.hasClass("wcpt-product-has-addons"),
      has_measurement = $product_rows.hasClass("wcpt-product-has-measurement"),
      has_nyp = $product_rows.hasClass("wcpt-product-has-name-your-price"),
      qty = "",
      params = {
        payload: {
          products: {},
          variations: {},
          attributes: {},
          addons: {},
          measurement: {},
          nyp: {}, // name your price
        },
      };

    if ($("body").hasClass("wcpt-photoswipe-visible")) {
      e.preventDefault();
      return;
    }

    // Request quote is handled by YITH AJAX; do not POST / follow href.
    if ($button.hasClass("wcpt-request-quote-button")) {
      e.preventDefault();
      return;
    }

    if (
      -1 !==
      $.inArray(link_code, [
        "product_link",
        "external_link",
        "custom_field",
        "custom_field_media_id",
        "custom_field_acf",
        "custom",
      ])
    ) {
      return;
    }

    e.preventDefault();

    // validation
    // -- variable product
    if (is_variable) {
      var variation_found = $product_rows.data("wcpt_variation_found"),
        variation_selected = $product_rows.data("wcpt_variation_selected"),
        variation_available = $product_rows.data("wcpt_variation_available"),
        variation_ops = $product_rows.data("wcpt_variation_ops");

      // if row has variation selection options but customer did not make selections, show error
      if (
        variation_ops &&
        (!variation_selected || !variation_found || !variation_available)
      ) {
        return;
      }
    }

    // -- disabled
    if (!is_variable && $button.hasClass("wcpt-disabled")) {
      return;
    }

    // -- name your price
    if (has_nyp) {
      var $nyp = get_nyp_input_element($product_rows);
      if ($nyp.length) {
        var error = false,
          name = $nyp.attr("data-wcpt-product-name"),
          min = $nyp.attr("min"),
          max = $nyp.attr("max");

        if (!$nyp.val()) {
          error = wcpt_nyp_error_message_templates["empty"];
        } else if (min && $nyp.val() < parseFloat(min)) {
          error = wcpt_nyp_error_message_templates["minimum_js"].replace(
            "%%MINIMUM%%",
            woocommerce_nyp_format_price(
              min,
              woocommerce_nyp_params.currency_format_symbol,
              true,
            ),
          );
        } else if (max && $nyp.val() > parseFloat(max)) {
          error = wcpt_nyp_error_message_templates["maximum_js"].replace(
            "%%MAXIMUM%%",
            woocommerce_nyp_format_price(
              max,
              woocommerce_nyp_params.currency_format_symbol,
              true,
            ),
          );
        }

        if (error) {
          alert(error);
          return;
        }
      }
    }

    // prepare params

    // -- quantity
    var $wcpt_qty = $(
        ".wcpt-quantity input.qty, .wcpt-quantity > select.wcpt-qty-select",
        $product_rows,
      ),
      $wc_qty = $(".cart .qty", $product_rows);

    if ($wc_qty.length) {
      // from WooCommerce form's qty field
      qty = $wc_qty.val();
    }

    if ($wcpt_qty.length) {
      // from WCPT's own qty element
      var val = parseFloat($wcpt_qty.val());
      if (isNaN(val) || !parseFloat($wcpt_qty.val())) {
        $wcpt_qty
          .filter("input")
          .first()
          .each(function () {
            var $this = $(this),
              min = $this.attr("data-wcpt-min");

            $this.val(min);
            limit_qty_controller($this.parent("wcpt-quantity"));
            val = $this.val();
          });
      }

      qty = val;
    }

    params.payload.products[product_id] = qty;

    // -- addons (only when the addon UI is actually printed & visible in the row;
    // select variation "attribute dropdowns" reuses cart_form markup and must not
    // count as having addons already collected)
    var has_inline_addons_form = wcpt_row_has_inline_addons_form($product_rows),
      addons = {};
    if (has_addons && has_inline_addons_form) {
      addons = wcpt_get_addons($product_rows);
      if (!$.isEmptyObject(addons)) {
        params.payload.addons[product_id] = addons;
      }
    }

    // -- measurement
    if (has_measurement) {
      var measurement = wcpt_get_measurement($product_rows);
      if (!$.isEmptyObject(measurement)) {
        params.payload.measurement[product_id] = measurement;
      }
    }

    // -- name your price
    if (has_nyp) {
      var nyp = wcpt_get_nyp($product_rows);
      if (nyp) {
        params.payload.nyp[product_id] = nyp;
      }
    }

    // -- variation
    if (is_variation) {
      var variation_id = $product_rows.attr("data-wcpt-variation-id"),
        variation_attributes = JSON.parse(
          $product_rows.attr("data-wcpt-variation-attributes"),
        ),
        $missing_attribute_select = $(
          ".wcpt-select-variation-attribute-term",
          $product_rows,
        );

      if ($missing_attribute_select.length) {
        $missing_attribute_select.each(function () {
          var $this = $(this),
            attribute = $this.attr("data-wcpt-attribute"),
            term = $this.val();

          if (term) {
            variation_attributes[attribute] = term;
          }
        });
      }

      if (typeof params.payload.variations[product_id] === "undefined") {
        params.payload.variations[product_id] = {};
      }
      params.payload.variations[product_id][variation_id] = qty;
      params.payload.attributes[variation_id] = variation_attributes;
    } else if ($product_rows.hasClass("wcpt-product-type-variable")) {
      var variation_id = $product_rows.data("wcpt_variation_id"),
        variation_attributes = $product_rows.data("wcpt_attributes");

      if (variation_id) {
        if (typeof params.payload.variations[product_id] === "undefined") {
          params.payload.variations[product_id] = {};
        }
        params.payload.variations[product_id][variation_id] = qty;
      }

      if (variation_attributes) {
        params.payload.attributes[variation_id] = variation_attributes;
      }
    }

    // prepare 'ajax_data' (required for non-AJAX req, submit over POST)
    var ajax_data = {
      action: "wcpt_add_to_cart",
      "add-to-cart": $product_rows.attr("data-wcpt-product-id"),
      product_id: product_id,
      quantity: qty,
    };

    // -- addons
    if (has_addons && has_inline_addons_form && !$.isEmptyObject(addons)) {
      $.extend(ajax_data, addons);
    }

    // -- measurement (submit via post)
    if (has_measurement) {
      var measurement = wcpt_get_measurement($product_rows);
      if (!$.isEmptyObject(measurement)) {
        $.extend(ajax_data, measurement);
      }
    }

    // -- name your price (submit via post)
    if (has_nyp) {
      var nyp = wcpt_get_nyp($product_rows);
      if (nyp) {
        ajax_data.nyp = nyp;
      }
    }

    // -- variation (submit via post)
    if (is_variable || is_variation) {
      if (variation_id) {
        ajax_data.variation_id = variation_id;
      }

      if (variation_attributes) {
        $.extend(ajax_data, variation_attributes);
      }
    }

    // receive notices from server?
    ajax_data.return_notice = link_code == "cart_ajax";

    // modal required
    if (
      is_composite ||
      is_bundle ||
      (is_variable && !complete_match) ||
      (is_variation && is_incomplete_variation(variation_attributes)) ||
      (has_addons && !has_inline_addons_form) ||
      (has_measurement && !params.payload.measurement[product_id]) ||
      (has_nyp && !params.payload.nyp[product_id])
    ) {
      // deploy modal immediately if it's in cache
      if (typeof window.wcpt_product_form[product_id] !== "undefined") {
        deploy_product_form_modal(
          window.wcpt_product_form[product_id],
          $button,
          ajax_data,
        );

        // else fetch modal from server and deploy
      } else {
        ajax_data.action = "wcpt_get_product_form_modal";
        ajax_data.lang = wcpt_i18n.lang;
        delete ajax_data["add-to-cart"];

        $.ajax({
          url: wcpt_params.wc_ajax_url.replace(
            "%%endpoint%%",
            "wcpt_get_product_form_modal",
          ),
          method: "POST",
          beforeSend: function () {
            window.wcpt_modal__last_requested_product_id = product_id;
            deploy_loading_modal();
          },
          data: ajax_data,
        }).done(function (response) {
          window.wcpt_product_form[product_id] = response;

          if (product_id === window.wcpt_modal__last_requested_product_id) {
            // skip if req. superseded
            $(".wcpt-product-form-loading-modal").trigger("wcpt_close"); // close loading modal
            deploy_product_form_modal(response, $button, ajax_data);
          }
        });
      }

      return false;
    }

    // all required info already available, no need for modal
    if (link_code == "cart_ajax") {
      wcpt_cart(params);
    } else {
      submit_via_post($button.attr("href"), ajax_data);
    }
  }

  function deploy_product_form_modal(markup, $button, ajax_data) {
    var $modal = $(markup);
    $modal.appendTo("body");
    $("body").addClass("wcpt-modal-on");
    prep_product_form($modal, $button, ajax_data);
    $("body").trigger("wcpt_product_modal_ready");
  }

  function deploy_loading_modal() {
    var $loading_modal = $($("#tmpl-wcpt-product-form-loading-modal").html());
    $("body").append($loading_modal);
    $loading_modal.on("wcpt_close", function () {
      $loading_modal.remove();
    });
  }

  function is_incomplete_variation(variation_attributes) {
    var is_incomplete_variation = false;
    $.each(variation_attributes, function (key, value) {
      if (!value) {
        is_incomplete_variation = true;
        return false;
      }
    });

    return is_incomplete_variation;
  }

  function submit_via_post(href, data) {
    // redirect by form
    var $form = $(
      '<form method="POST" action="' +
        href +
        '" style="display: none;"></form>',
    );
    $.each(data, function (key, val) {
      if (key == "action") return; // continue
      var $input = $('<input type="hidden" name="' + key + '" value="" />');
      $input.val(val);
      $form.append($input);
    });
    $form.append('<input type="hidden" name="wcpt_request" value="true" />');
    $form.appendTo($("body")).submit();
  }

  function prep_product_form($modal, $button, pre_select) {
    var link_code = $button.attr("data-wcpt-link-code"),
      href = link_code == "cart_ajax" ? "" : $button.attr("href");

    $modal.on("wcpt_close", function () {
      $modal.remove();
      $("body").removeClass("wcpt-modal-on");
    });

    $(".cart", $modal).each(function () {
      var $form = $(this);

      if ($form.hasClass("variations_form")) {
        $form.wc_variation_form();
      } else {
        // simple product (probably with addon or measurement)
        $form.append(
          '<input name="add-to-cart" type="hidden" value="' +
            pre_select["product_id"] +
            '">',
        );
      }

      // init addons
      if (typeof WC_PAO === "object") {
        new WC_PAO.Form($form);
      } else {
        if ($.fn.init_addon_totals) {
          $form.init_addon_totals();
        }
        if (typeof wcPaoInitAddonTotals === "object") {
          wcPaoInitAddonTotals.init($form);
        }
      }

      // init measurement
      if (typeof wcpt_wc_mc_init_cart !== "undefined") {
        $form.each(wcpt_wc_mc_init_cart);
      }

      // cart: name your price
      if (typeof jQuery.fn.wc_nyp_form !== "undefined") {
        $form.wc_nyp_form();
      }

      $form.attr("action", href);

      $(".qty", $form).attr("autocomplete", "off");

      if (pre_select) {
        $.each(pre_select, function (key, val) {
          var $control = $form.find("[name='" + key + "']");
          if ($control.is("input.qty")) {
            // working on input
            val = parseFloat(val);
            var min = $control.attr("min")
              ? parseFloat($control.attr("min"))
              : 0;
            var max = $control.attr("max")
              ? parseFloat($control.attr("max"))
              : false;

            // respect min
            if (val < min || isNaN(val)) {
              val = min;
            }

            // respect max
            if (max && val > max) {
              val = max;
            }
          }
          $control.val(val);
        });
      }

      // try and apply quantity on default variation
      if (pre_select.quantity) {
        $form.one("show_variation", function () {
          var $form_qty = $(".qty", $form),
            min = $form_qty.attr("min"),
            max = $form_qty.attr("max");
          if (
            (!min || min <= pre_select.quantity) &&
            (!max || max >= pre_select.quantity)
          ) {
            $form_qty.val(pre_select.quantity);
          }
        });
      }

      if (link_code == "cart_ajax") {
        $form.on("submit", function (e) {
          e.preventDefault();

          var external_payload = {};

          $.each($form.serializeArray(), function (i, field) {
            if (typeof external_payload[field.name] === "undefined") {
              external_payload[field.name] = field.value;
            } else {
              // should be array
              if (typeof external_payload[field.name] !== "object") {
                external_payload[field.name] = [external_payload[field.name]];
              }
              external_payload[field.name].push(field.value);
            }
          });

          wcpt_cart({
            external_payload: external_payload,
            payload: { variation_form: true },
          });

          $modal.trigger("wcpt_close");
        });
      }

      // reset qty in row
      var $rows = wcpt_get_sibling_rows($button.closest(".wcpt-row"));
      $rows
        .find(".qty[data-wcpt-return-to-initial=1]")
        .val(0)
        .first()
        .trigger("change");
    });
  }

  function disable_button($button, add_condition) {
    if (add_condition) {
      $button.addClass(add_condition);
    }

    $button.addClass("wcpt-disabled");
  }

  function enable_button($button, clear_condition) {
    if (clear_condition) {
      $button.removeClass(clear_condition);
    }

    if (
      // list of conditions
      !$button.hasClass("wcpt-all-variations-out-of-stock") &&
      !$button.hasClass("wcpt-variation-out-of-stock") &&
      !$button.hasClass("wcpt-no-variation-selected") &&
      !$button.hasClass("wcpt-quantity-input-error") &&
      !$button.hasClass("wcpt-out-of-stock")
    ) {
      $button.removeClass("wcpt-disabled");
    }
  }

  function loading_badge_on_button($button) {
    disable_button($button);
    if (!$button.find(".wcpt-cart-badge-refresh").length) {
      var svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-loader" color="#384047"><line x1="12" y1="2" x2="12" y2="6"></line><line x1="12" y1="18" x2="12" y2="22"></line><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"></line><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"></line><line x1="2" y1="12" x2="6" y2="12"></line><line x1="18" y1="12" x2="22" y2="12"></line><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"></line><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"></line></svg>';
      $button.append('<i class="wcpt-cart-badge-refresh">' + svg + "</i>");
    }
  }

  function add_count_badge_to_button(in_cart, $button) {
    if (!parseFloat(in_cart)) {
      $(".wcpt-cart-badge-number, .wcpt-cart-badge-refresh", $button).remove();
      return;
    }

    // if( $button.closest('.wcpt-row').hasClass('wcpt-sold-individually') ){
    //   in_cart = '✓';
    // }

    if (!$button.find(".wcpt-cart-badge-number").length) {
      $button.append('<i class="wcpt-cart-badge-number">' + in_cart + "</i>");
    } else {
      $button.find(".wcpt-cart-badge-number").html(in_cart);
    }

    if ($button.find(".wcpt-cart-badge-refresh").length) {
      $button.find(".wcpt-cart-badge-refresh").remove();
    }
  }

  // search
  // -- submit
  $("body").on("click", ".wcpt-search-submit", search_submit);
  $("body").on("keydown", ".wcpt-search-input", search_submit);
  function search_submit(e) {
    var $this = $(this),
      $search = $this.closest(".wcpt-search"),
      $input = $search.find(".wcpt-search-input"),
      table_id = $search.attr("data-wcpt-table-id"),
      $container = $("#wcpt-" + table_id),
      $nav_modal = $this.closest(".wcpt-nav-modal"),
      $nav = $this.closest(".wcpt-navigation"),
      keywords = $input.val().trim(),
      previous_keywords = $input.attr("data-wcpt-value"),
      query = $input.attr("name") + "=" + encodeURIComponent(keywords),
      $wrapper = $input.closest(".wcpt-search-wrapper"),
      append = !$wrapper.hasClass("wcpt-search--reset-others");

    if (previous_keywords === keywords) {
      return;
    }

    var is_enter =
      $(e.target).is(".wcpt-search-input") &&
      e.type == "keydown" &&
      (e.keyCode == 13 || e.which == 13 || e.key === "Enter");
    var is_submit_click =
      $(e.target).closest(".wcpt-search-submit").length && e.type == "click";

    if (!is_enter && !is_submit_click) {
      return;
    }

    // Modal: Enter keeps the popup open so shoppers can keep editing filters.
    // Apply still runs from the Apply button (or the search submit icon).
    if ($nav_modal.length && is_enter) {
      e.preventDefault();
      $input.attr("data-wcpt-value", keywords);
      $search.toggleClass("wcpt-active", keywords !== "");
      nav_filter_feedback($nav_modal.find(".wcpt-navigation"));
      if ($nav_modal.hasClass("wcpt-nav-modal--display-split_view")) {
        nav_modal_refresh_split_dots($nav_modal);
      }
      return;
    }

    if ($nav_modal.length) {
      $nav_modal.find(".wcpt-nm-apply").trigger("click");
      return;
    }

    if (append) {
      $nav.trigger("change");
    } else {
      // reset other filters
      attempt_ajax($container, query, append, "filter");
    }
  }
  // -- clear
  $("body").on("input", ".wcpt-search-input", function () {
    var $input = $(this);
    $input
      .closest(".wcpt-search")
      .toggleClass("wcpt-active", $.trim($input.val() || "") !== "");
  });
  $("body").on("click", ".wcpt-search-clear", function (e) {
    var $this = $(this),
      $search = $this.closest(".wcpt-search"),
      $input = $search.find(".wcpt-search-input"),
      table_id = $search.attr("data-wcpt-table-id"),
      $container = $("#wcpt-" + table_id),
      $nav_modal = $this.closest(".wcpt-nav-modal"),
      query = "&" + $input.attr("name") + "=",
      append = true;
    $input.val("");

    if ($nav_modal.length) {
      $(".wcpt-nm-apply").click();
      return;
    }

    attempt_ajax($container, query, append, "filter");

    if ($nav_modal.length) {
      $nav_modal.trigger("wcpt_close");
    }
  });

  // download button - responsive fix
  if (wcpt_params.initial_device !== "laptop") {
    $("body").on("click", ".wcpt-button[download]", function (e) {
      e.preventDefault();
      var $this = $(this),
        url = $this.attr("href");

      if (!url) {
        return;
      }

      // Masked stream URLs: download in a hidden iframe to avoid a blank tab
      // and keep the real remote URL off the address bar.
      if (url.indexOf("wcpt_stream=") !== -1) {
        var iframe = document.createElement("iframe");
        iframe.style.display = "none";
        iframe.setAttribute("aria-hidden", "true");
        iframe.src = url;
        document.body.appendChild(iframe);
        setTimeout(function () {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        }, 120000);
        return;
      }

      window.open(url, "_blank", false);
    });
  }

  // dropdown / tooltip

  // currently assigned trigger ev
  // -- default
  window.wcpt_global_tooltip_trigger_mode = "hover"; // hover (default) | click
  // -- switch to click
  $(window).on("touchstart", function () {
    window.wcpt_global_tooltip_trigger_mode = "click";
  });
  // -- switch to hover
  $(window).on("resize", function () {
    window.wcpt_global_tooltip_trigger_mode = "hover";
  });

  var target_selector =
      ".wcpt-dropdown, .wcpt-tooltip:not(.wcpt-tooltip--inside-portal)",
    $body = $("body");

  $body.on("mouseenter", target_selector, dropdown_hover_open);
  $body.on("mouseleave", target_selector, dropdown_hover_close);
  $body.on("click", dropdown_touch_toggle);

  function get_event_type_for_dropdown($dropdown) {
    var is_tooltip = !!$dropdown.closest(".wcpt-tooltip").length,
      is_in_sidebar = !!$dropdown.closest(
        ".wcpt-left-sidebar, .wcpt-was-left-sidebar",
      ).length;

    // click ev type is forced
    if (
      // -- tooltip / nav filter set to open on click
      $dropdown.hasClass("wcpt-tooltip--open-on-click") ||
      $dropdown.hasClass("wcpt-dropdown--open-on-click") ||
      // -- we are on touchscreen
      wcpt_global_tooltip_trigger_mode == "click"
    ) {
      return "click";
    }

    // filters in sidebar alway use click
    if (!is_tooltip && is_in_sidebar) {
      return "click";
    }

    return "hover";
  }

  function dropdown_hover_open(e) {
    var $this = $(this);

    if ("hover" !== get_event_type_for_dropdown($this)) {
      return;
    }

    // hover intent
    // if( $this.hasClass('wcpt-tooltip--hover-intent-enabled') ){
    var clear_timeout = setTimeout(function () {
      // if( ! $this.is(':hover') ) return;
      $this.addClass("wcpt-open");
      fix_tooltip_position($this);
    }, 200);

    $this.data("wcpt_hover_intent_clear_timeout", clear_timeout);
  }

  function dropdown_hover_close(e) {
    var $this = $(this);

    if ("hover" !== get_event_type_for_dropdown($this)) {
      return;
    }

    // hover intent
    var clear_timeout = $this.data("wcpt_hover_intent_clear_timeout");
    if (clear_timeout) {
      clearTimeout(clear_timeout);
    }

    $this.removeClass("wcpt-open");
  }

  function dropdown_touch_toggle(e) {
    var $target = $(e.target),
      container_selector = ".wcpt-dropdown, .wcpt-tooltip",
      content_selector =
        "> .wcpt-dropdown-menu, > .wcpt-tooltip-content-wrapper > .wcpt-tooltip-content",
      $dropdown = $target.closest(container_selector),
      $content = $dropdown.find(content_selector),
      $body = $("body");

    // clicked outside any tooltip / filter
    if (!$dropdown.length) {
      // Close tooltips, header dropdowns, and comboboxes (incl. sidebar).
      // Accordion sidebar / nav-modal dropdowns stay open by design.
      if (!$target.closest(".wcpt-nav-modal").length) {
        $body.find(container_selector).each(function () {
          var $el = $(this);
          if ($el.hasClass("wcpt-tooltip") || $el.hasClass("wcpt-combobox")) {
            $el.removeClass("wcpt-open");
            return;
          }
          if (
            !$el.closest(".wcpt-nav-modal").length &&
            !$el.closest(".wcpt-left-sidebar").length
          ) {
            $el.removeClass("wcpt-open");
          }
        });
      }

      return;
    }

    if ("click" !== get_event_type_for_dropdown($dropdown)) {
      return;
    }

    // Button rows keep their own heading toggle. This handler would flip
    // wcpt-open as well and the two clicks would cancel each other.
    if ($dropdown.hasClass("wcpt-options-as-buttons")) {
      return;
    }

    // clicked in dropdown
    if ($dropdown.length) {
      // -- clicked in content
      if ($target.closest($content).length) {
        // return;
        // -- clicked on trigger
      } else {
        // close all others

        // -- except parents and other open sidebar accordion filters
        //    (sidebar comboboxes are floating menus and should close)
        var $parents = $dropdown.parents(container_selector),
          $sidebar_accordions = $(".wcpt-left-sidebar .wcpt-dropdown").not(
            ".wcpt-combobox",
          );

        $body
          .find(container_selector)
          .not($dropdown.add($parents).add($sidebar_accordions))
          .removeClass("wcpt-open");

        $dropdown.toggleClass("wcpt-open");

        // close all children
        if (!$dropdown.hasClass("wcpt-open")) {
          $dropdown.find(container_selector).removeClass("wcpt-open");
        } else if ($dropdown.hasClass("wcpt-combobox")) {
          focus_combobox_menu_search($dropdown);
        }

        // popup enabled
        if ($dropdown.hasClass("wcpt-tooltip--popup-enabled")) {
          if ($dropdown.hasClass("wcpt-open")) {
            // need to run open logic earlier
            $body.addClass("wcpt-tooltip-popup-displayed");
          } else {
            $body.removeClass("wcpt-tooltip-popup-displayed");
          }
        }
      }

      fix_tooltip_position($dropdown);
    }
  }

  function focus_combobox_menu_search($combobox) {
    var $search = $combobox.find(
      "> .wcpt-dropdown-menu > .wcpt-search-filter-options",
    );
    if (!$search.length) {
      $search = $combobox.find(".wcpt-search-filter-options").first();
    }
    if (!$search.length) {
      return;
    }

    // Defer so the menu is visible before focus (avoids scroll jump / no-op).
    setTimeout(function () {
      if ($combobox.hasClass("wcpt-open")) {
        $search.trigger("focus");
      }
    }, 0);
  }

  // Match sidebar combobox menu to the bordered trigger (not the padded filter).
  function sync_sidebar_combobox_menu_width($combobox) {
    var $heading = $combobox.children(".wcpt-filter-heading");
    var $menu = $combobox.children(".wcpt-dropdown-menu");
    if (!$heading.length || !$menu.length) {
      return;
    }

    var filterEl = $combobox[0],
      headingEl = $heading[0],
      filterRect = filterEl.getBoundingClientRect(),
      headingRect = headingEl.getBoundingClientRect(),
      cs = window.getComputedStyle(filterEl),
      borderLeft = parseFloat(cs.borderLeftWidth) || 0,
      borderTop = parseFloat(cs.borderTopWidth) || 0,
      left = headingRect.left - filterRect.left - borderLeft,
      top = headingRect.bottom - filterRect.top - borderTop,
      width = headingRect.width;

    $menu.each(function () {
      this.style.setProperty("left", left + "px", "important");
      this.style.setProperty("right", "auto", "important");
      this.style.setProperty("width", width + "px", "important");
      this.style.setProperty("min-width", width + "px", "important");
      this.style.setProperty("max-width", width + "px", "important");
      this.style.setProperty("top", top + "px", "important");
    });
  }

  function fix_tooltip_position($tooltip) {
    // correct position
    var $content = $tooltip.find(
        " > .wcpt-dropdown-menu, > .wcpt-tooltip-content-wrapper > .wcpt-tooltip-content",
      ),
      content_width = $content.outerWidth(false),
      offset_left = $content.offset().left,
      page_width = $(window).width();

    if ($tooltip.hasClass("wcpt-tooltip")) {
      // tooltip

      // if tooltip is already in portal, don't move it
      if ($tooltip.closest(".wcpt-tooltip-portal").length) {
        return;
      }

      // narrow width
      $content.css("max-width", "");
      var $container, margin;

      if ($tooltip.hasClass("wcpt-tooltip--popup-enabled")) {
        $container = $("body");
        margin = 40;
      } else {
        $container = $tooltip.closest(".wcpt-table-scroll-wrapper-outer").length
          ? $tooltip.closest(".wcpt-table-scroll-wrapper-outer")
          : $("body");
        margin = 20;
      }

      var container_rect = $.extend({}, $container[0].getBoundingClientRect()),
        content_rect = $content[0].getBoundingClientRect();

      var $freezeTable = $(".frzTbl-table", $container).not(
        ".frzTbl-clone-table",
      );

      if ($content.closest($freezeTable).length) {
        // target is inside the original freeze_table
        var $left_freeze_column =
            $freezeTable.data("freezeTable").el.$frozenColumnsLeft,
          $right_freeze_column =
            $freezeTable.data("freezeTable").el.$frozenColumnsRight;

        container_rect.left += $left_freeze_column.width();
        container_rect.right -= $right_freeze_column.width();
        container_rect.width =
          container_rect.width -
          $left_freeze_column.width() -
          $right_freeze_column.width();
      }

      if (container_rect.width < parseInt(content_rect.width) + margin * 2) {
        $content.css("max-width", container_rect.width - margin * 2);
      }

      // vertical position
      var $content_wrapper = $content.parent(),
        content_wrapper_width = $content_wrapper.width(),
        viewport_height = $(window).height();

      $content_wrapper.attr("data-wcpt-position", "");
      content_rect = $content[0].getBoundingClientRect(); // refresh

      // Check if tooltip would go above viewport or container top
      if (content_rect.top - 150 < 0) {
        // Position above if not enough space below
      } else {
        $content.parent().attr("data-wcpt-position", "above");
      }

      // // Check if tooltip would go below viewport or container bottom
      // if (
      //   content_rect.bottom + 30 > viewport_height ||
      //   container_rect.bottom < content_rect.bottom + 30
      // ) {
      //   // Position above if not enough space below
      //   $content.parent().attr("data-wcpt-position", "above");
      // }

      // horizontal position
      $content.css({ left: "", right: "" });
      content_rect = $content[0].getBoundingClientRect(); // refresh

      var arrow_margin = 20; // how close arrow gets to left/ right edge

      if (content_rect.left - 15 < container_rect.left) {
        // excess left
        var left = 15 + container_rect.left - content_rect.left,
          limit = content_wrapper_width / 2 - arrow_margin;

        if (left > limit) {
          left = limit;
        }

        $content.css("left", left);
      } else if (content_rect.right + 15 > container_rect.right) {
        // excess right
        var right = content_rect.right - container_rect.right + 15,
          limit = content_wrapper_width / 2 - arrow_margin;

        if (right > limit) {
          right = limit;
        }

        $content.css("right", right);
      }
    } else {
      // dropdown
      // Sidebar combobox: lock the floating menu to the trigger width/left.
      // (Absolute % width uses the filter padding box, which is wider than
      // the bordered combobox when section padding is on the filter.)
      // Skip the phone/tablet filter modal — menus stay in-flow there.
      if (
        $tooltip.hasClass("wcpt-combobox") &&
        $tooltip.closest(".wcpt-nav-modal").length
      ) {
        $tooltip
          .children(".wcpt-dropdown-menu, .wcpt-hierarchy")
          .each(function () {
            this.style.removeProperty("left");
            this.style.removeProperty("right");
            this.style.removeProperty("width");
            this.style.removeProperty("min-width");
            this.style.removeProperty("max-width");
            this.style.removeProperty("top");
          });
      } else if (
        $tooltip.hasClass("wcpt-combobox") &&
        $tooltip.closest(".wcpt-left-sidebar").length
      ) {
        sync_sidebar_combobox_menu_width($tooltip);
      } else {
        if (content_width + 30 > page_width) {
          $content.outerWidth(page_width - 30);
          var content_width = $content.outerWidth(false);
        }

        if ($content.offset().left + content_width > page_width) {
          // offscreen right
          var offset_required =
            $content.offset().left + content_width - page_width;
          $content.css("left", "-=" + (offset_required + 15));
        } else if ($content.offset().left < 0) {
          // offscreen left
          $content.css("left", Math.abs($content.offset().left - 15));
        }
      }
    }

    // tooltip arrow
    if ($tooltip.hasClass("wcpt-tooltip")) {
      var $label = $tooltip.find("> .wcpt-tooltip-label"),
        offset_left = $label.offset().left,
        width = $label.outerWidth(),
        $arrow = $("> .wcpt-tooltip-arrow", $content);

      $arrow.css(
        "left",
        offset_left - $content.offset().left + width / 2 + "px",
      );
    }

    // place tooltip in portal
    if (
      $tooltip.hasClass("wcpt-tooltip") &&
      $container.hasClass("wcpt-table-scroll-wrapper-outer")
    ) {
      var container_rect = $container[0].getBoundingClientRect();
      var content_rect = $content[0].getBoundingClientRect();

      var $row = $tooltip.closest(".wcpt-row, .wcpt-heading-row"),
        $cell = $tooltip.closest(".wcpt-cell, .wcpt-heading");

      $container.children(".wcpt-tooltip-portal").remove();

      // Get all data attributes from the original row
      var rowAttributes = "";
      $.each($row[0].attributes, function (i, attr) {
        if (attr.name.startsWith("data-")) {
          rowAttributes += " " + attr.name + '="' + attr.value + '"';
        }
      });

      var $portal = $(
        '<div class="wcpt-tooltip-portal">' +
          '<div class="wcpt-table">' +
          '<div class="' +
          $row.attr("class") +
          '"' +
          rowAttributes +
          ">" +
          '<div class="' +
          $cell.attr("class") +
          '">' +
          '<div class="wcpt-item-row"></div>' +
          "</div>" +
          "</div>" +
          "</div>" +
          "</div>",
      );
      $portal
        .find(".wcpt-item-row")
        .html($tooltip.clone().addClass("wcpt-tooltip--inside-portal"));

      $portal.find(".wcpt-row").data($row.data());

      var wrapper_rect = $content_wrapper[0].getBoundingClientRect();
      $portal.find(".wcpt-tooltip-content-wrapper").css({
        position: "fixed",
        top: wrapper_rect.top + "px",
        left: wrapper_rect.left + "px",
      });

      var content_rect = $content[0].getBoundingClientRect();

      var $portal_content = $portal.find(".wcpt-tooltip-content");
      $portal_content.css({
        width: content_rect.width + "px",
        transform: "translateY(4px)",
        opacity: 0,
      });
      $content.css({
        display: "none",
      });
      $container.append($portal);

      // animate
      setTimeout(function () {
        $portal_content.css({
          transform: "translateY(0px)",
          opacity: 1,
        });
      }, 1);

      var $sticky_table_scroll_wrapper = $tooltip.closest(
        ".frzTbl-table-wrapper",
      );

      // Generate unique namespace for this tooltip instance
      var portalNamespace =
        "wcpt_portal_" + Math.random().toString(36).substr(2, 9);

      function remove_portal() {
        // Remove all event handlers using unique namespace
        $container.off("mousemove." + portalNamespace);
        $(window).off("scroll." + portalNamespace);
        $container.off("scroll." + portalNamespace);
        $("body").off("click." + portalNamespace);
        $sticky_table_scroll_wrapper.off("scroll." + portalNamespace);

        $portal.remove();
        $content.css("display", "");
        $tooltip.removeClass("wcpt-open");
      }

      // Store namespace on portal element for future reference
      $portal.data("portalNamespace", portalNamespace);

      // remove portal based on
      // -- mouse hover
      if (!$tooltip.hasClass("wcpt-tooltip--open-on-click")) {
        $container.on("mousemove." + portalNamespace, function (e) {
          var $target = $(e.target);
          if (
            !$target.closest($portal).length &&
            !$target.closest($tooltip).length
          ) {
            remove_portal();
          }
        });
      } else {
        // -- click outside
        $("body").on("click." + portalNamespace, function (e) {
          if (!$(e.target).closest($portal).length) {
            remove_portal();
          }
        });
      }
      // -- scroll
      $(window).on("scroll." + portalNamespace, function () {
        remove_portal();
      });
      $container.on("scroll." + portalNamespace, function () {
        remove_portal();
      });
      $sticky_table_scroll_wrapper.on("scroll." + portalNamespace, function () {
        remove_portal();
      });
    }
  }

  // tooltip with content hover disabled
  $("body").on("click mouseover", ".wcpt-tooltip-content", function () {
    var $this = $(this),
      $tooltip = $this.closest(".wcpt-tooltip");

    if ($tooltip.hasClass("wcpt-tooltip--hover-disabled")) {
      $tooltip.removeClass("wcpt-open");
    }
  });

  // close dropdown when grab and scroll starts
  $("body").on("freeze_table__grab_and_scroll__start", function () {
    $(
      ".wcpt-navigation:not(.wcpt-left-sidebar) .wcpt-dropdown.wcpt-open",
    ).removeClass("wcpt-open");
  });

  // Unique key for matching the same filter/search across header + sidebar
  function get_nav_filter_dedupe_key($el) {
    if ($el.hasClass("wcpt-search-wrapper") || $el.hasClass("wcpt-search")) {
      var $input = $el
        .find(".wcpt-search-input")
        .addBack(".wcpt-search-input")
        .first();
      var name = $input.attr("name") || "";
      return name ? "search:" + name : "";
    }

    if (!$el.hasClass("wcpt-filter") && !$el.is(".wcpt-filter")) {
      return "";
    }

    var filter = $el.attr("data-wcpt-filter");
    if (!filter) {
      return "";
    }

    return (
      filter +
      "|" +
      ($el.attr("data-wcpt-taxonomy") || "") +
      "|" +
      ($el.attr("data-wcpt-meta-key") || "")
    );
  }

  // Checkbox dropdown/combobox, and sidebar button accordions: keep the
  // menu open across filter AJAX unless the user closes it mid-request.
  function is_sidebar_button_accordion($filter) {
    return (
      $filter.hasClass("wcpt-options-as-buttons") &&
      !!$filter.closest(".wcpt-left-sidebar").length
    );
  }

  function is_checkbox_menu_filter($filter) {
    return (
      $filter.hasClass("wcpt-filter") &&
      ($filter.hasClass("wcpt-dropdown") ||
        is_sidebar_button_accordion($filter)) &&
      $filter.find('input[type="checkbox"]').length > 0
    );
  }

  function find_checkbox_menu_filters($root, openOnly) {
    var $set = $root.find(
      ".wcpt-filter.wcpt-dropdown, .wcpt-left-sidebar .wcpt-filter.wcpt-options-as-buttons",
    );
    if (openOnly) {
      $set = $set.filter(".wcpt-open");
    }
    return $set.filter(function () {
      return is_checkbox_menu_filter($(this));
    });
  }

  function disconnect_keep_open_filter_observer($container) {
    var observer = $container.data("wcpt_keep_open_filter_observer");
    if (observer) {
      observer.disconnect();
      $container.removeData("wcpt_keep_open_filter_observer");
    }
  }

  function clear_keep_open_filters($container) {
    disconnect_keep_open_filter_observer($container);
    $container.removeData("wcpt_keep_open_filters");
    $container.removeData("wcpt_keep_open_apply_rid");
  }

  function any_open_checkbox_menu_filter_with_key($container, key) {
    var found = false;

    find_checkbox_menu_filters($container, true).each(function () {
      if (get_nav_filter_dedupe_key($(this)) === key) {
        found = true;
        return false;
      }
    });

    return found;
  }

  function start_keep_open_filter_tracking($container, requestId) {
    var keys = {},
      $tracked,
      observer;

    clear_keep_open_filters($container);

    $tracked = find_checkbox_menu_filters($container, true);

    $tracked.each(function () {
      var key = get_nav_filter_dedupe_key($(this));
      if (key) {
        keys[key] = true;
      }
    });

    if (!Object.keys(keys).length) {
      return;
    }

    $container.data("wcpt_keep_open_filters", {
      rid: requestId,
      keys: keys,
    });

    if (typeof MutationObserver === "undefined") {
      return;
    }

    // Only watch the open checkbox menus we care about (not every dropdown).
    observer = new MutationObserver(function (mutations) {
      var state = $container.data("wcpt_keep_open_filters");
      if (!state || state.rid !== requestId || !state.keys) {
        return;
      }

      mutations.forEach(function (mutation) {
        var el = mutation.target,
          $filter,
          key;

        if (
          mutation.type !== "attributes" ||
          mutation.attributeName !== "class" ||
          !el ||
          !el.classList ||
          el.classList.contains("wcpt-open")
        ) {
          return;
        }

        $filter = $(el);
        if (!is_checkbox_menu_filter($filter)) {
          return;
        }

        key = get_nav_filter_dedupe_key($filter);
        // Header + sidebar share a key — only drop it when no copy is still open.
        if (
          key &&
          state.keys[key] &&
          !any_open_checkbox_menu_filter_with_key($container, key)
        ) {
          delete state.keys[key];
        }
      });
    });

    $tracked.each(function () {
      observer.observe(this, {
        attributes: true,
        attributeFilter: ["class"],
      });
    });

    $container.data("wcpt_keep_open_filter_observer", observer);
  }

  function restore_keep_open_filters($container, options) {
    var applyRid = $container.data("wcpt_keep_open_apply_rid"),
      state = $container.data("wcpt_keep_open_filters"),
      keys,
      $restored = $(),
      preserveState = options && options.preserveState;

    // Ignore stale responses when a newer AJAX request already owns tracking.
    if (
      applyRid == null ||
      !state ||
      state.rid !== applyRid ||
      !state.keys ||
      !Object.keys(state.keys).length
    ) {
      if (!preserveState) {
        $container.removeData("wcpt_keep_open_apply_rid");
      }
      return;
    }

    keys = state.keys;

    if (!preserveState) {
      $container.removeData("wcpt_keep_open_apply_rid");
      disconnect_keep_open_filter_observer($container);
      $container.removeData("wcpt_keep_open_filters");
    }

    find_checkbox_menu_filters($container, false).each(function () {
      var $filter = $(this),
        key = get_nav_filter_dedupe_key($filter);

      if (!key || !keys[key]) {
        return;
      }

      // Disable open transition so AJAX restore doesn't replay the fade/slide.
      $filter.addClass("wcpt-open-instant wcpt-open wcpt-filter-open");
      // Force style flush while transitions are off.
      void this.offsetWidth;
      $restored = $restored.add($filter);

      if ($filter.hasClass("wcpt-combobox")) {
        fix_tooltip_position($filter);
      }
    });

    if ($restored.length) {
      requestAnimationFrame(function () {
        $restored.removeClass("wcpt-open-instant");
      });
    }
  }

  // Match other instances of the same filter across header / sidebar / etc.
  function find_duplicate_filters($filter, $nav) {
    var filter = $filter.attr("data-wcpt-filter");
    if (!filter) {
      return $();
    }

    var selector = '.wcpt-filter[data-wcpt-filter="' + filter + '"]',
      taxonomy = $filter.attr("data-wcpt-taxonomy"),
      meta_key = $filter.attr("data-wcpt-meta-key");

    if (taxonomy) {
      selector += '[data-wcpt-taxonomy="' + taxonomy + '"]';
    }
    if (meta_key) {
      selector += '[data-wcpt-meta-key="' + meta_key + '"]';
    }

    return $nav.find(selector);
  }

  // When phone/tablet flattens header + sidebar into one strip, hide later
  // copies of the same filter so each filter only appears once.
  function hide_responsive_duplicate_nav_filters($wcpt) {
    $wcpt
      .find(".wcpt-nav-duplicate-hidden")
      .removeClass("wcpt-nav-duplicate-hidden");

    if (get_device() === "laptop") {
      return;
    }

    // Only needed when the sidebar was converted into the combined header strip
    if (!$wcpt.find(".wcpt-was-left-sidebar").length) {
      return;
    }

    var seen = {};
    $wcpt
      .find(".wcpt-navigation-wrapper")
      .find(".wcpt-filter, .wcpt-search-wrapper")
      .each(function () {
        var $el = $(this);
        if ($el.closest(".wcpt-nav-modal-tpl, .wcpt-nav-modal").length) {
          return;
        }

        var key = get_nav_filter_dedupe_key($el);
        if (!key) {
          return;
        }

        if (seen[key]) {
          $el.addClass("wcpt-nav-duplicate-hidden");
        } else {
          seen[key] = true;
        }
      });
  }

  // Remember each search's laptop-nav home so it can be restored on resize
  function remember_responsive_search_home($search) {
    if ($search.data("wcptResponsiveSearchHome")) {
      return;
    }

    $search.data("wcptResponsiveSearchHome", {
      parent: $search.parent(),
      next: $search.next(),
      prev: $search.prev(),
    });
    $search.attr("data-wcpt-responsive-search-home", "1");
  }

  function remember_responsive_search_appearance($search) {
    if ($search.data("wcptResponsiveSearchAppearance")) {
      return;
    }

    var $heading = $search.children(".wcpt-search-heading").first(),
      $input = $search.find(".wcpt-search-input").first();

    $search.data("wcptResponsiveSearchAppearance", {
      headingHtml: $heading.length ? $heading.prop("outerHTML") : null,
      placeholder: $input.length ? $input.attr("placeholder") || "" : "",
    });
  }

  function restore_responsive_search_appearance($search) {
    var appearance = $search.data("wcptResponsiveSearchAppearance"),
      $input = $search.find(".wcpt-search-input").first();

    if (!appearance) {
      return;
    }

    $search.children(".wcpt-search-heading").remove();
    if (appearance.headingHtml) {
      $search.prepend(appearance.headingHtml);
    }

    if ($input.length) {
      $input.attr("placeholder", appearance.placeholder);
    }
  }

  function apply_responsive_search_overrides($search, $slot) {
    var heading_mode = $slot.attr("data-wcpt-heading-mode") || "keep",
      placeholder_mode = $slot.attr("data-wcpt-placeholder-mode") || "keep",
      heading_text = $slot.attr("data-wcpt-heading") || "",
      placeholder_text = $slot.attr("data-wcpt-placeholder") || "",
      $heading,
      $input;

    remember_responsive_search_appearance($search);

    $heading = $search.children(".wcpt-search-heading").first();
    $input = $search.find(".wcpt-search-input").first();

    if (heading_mode === "hide") {
      if ($heading.length) {
        $heading.remove();
      }
    } else if (heading_mode === "change") {
      if ($heading.length) {
        $heading.empty().text(heading_text);
      } else if (heading_text) {
        $search.prepend(
          $('<div class="wcpt-search-heading"></div>').text(heading_text),
        );
      }
    }

    if (placeholder_mode === "change" && $input.length) {
      $input.attr("placeholder", placeholder_text);
    }
  }

  function restore_responsive_search_home($search) {
    var home = $search.data("wcptResponsiveSearchHome");

    restore_responsive_search_appearance($search);

    if (!home || !home.parent || !home.parent.length) {
      return;
    }

    if (
      home.next &&
      home.next.length &&
      home.next.parent().get(0) === home.parent.get(0)
    ) {
      $search.insertBefore(home.next);
    } else if (
      home.prev &&
      home.prev.length &&
      home.prev.parent().get(0) === home.parent.get(0)
    ) {
      $search.insertAfter(home.prev);
    } else {
      home.parent.append($search);
    }
  }

  // On phone/tablet, move laptop Search elements into the responsive Search slot.
  // On laptop, put them back. Keeps original input names / settings intact.
  function place_responsive_searches($wcpt) {
    var $slot = $wcpt.find(".wcpt-responsive-search").first();
    if (!$slot.length) {
      return;
    }

    // Always restore first so resize / AJAX starts from laptop positions
    $wcpt
      .find(".wcpt-search-wrapper[data-wcpt-responsive-search-home]")
      .each(function () {
        restore_responsive_search_home($(this));
      });

    if (get_device() === "laptop") {
      return;
    }

    var $searches = $wcpt
      .find(
        ".wcpt-header .wcpt-search-wrapper, .wcpt-left-sidebar .wcpt-search-wrapper, .wcpt-was-left-sidebar .wcpt-search-wrapper",
      )
      .filter(function () {
        var $el = $(this);
        return !$el.closest(
          ".wcpt-nav-modal-tpl, .wcpt-nav-modal, .wcpt-responsive-search",
        ).length;
      });

    // Prefer unique searches (header + sidebar may both have the same one)
    $searches = dedupe_nav_elements($searches);

    $searches.each(function () {
      var $search = $(this);
      remember_responsive_search_home($search);
      apply_responsive_search_overrides($search, $slot);
      $slot.append($search);
    });
  }

  // Keep first of each unique filter/search; drop later duplicates from a set
  function dedupe_nav_elements($set) {
    var seen = {};
    return $set.filter(function () {
      var key = get_nav_filter_dedupe_key($(this));
      if (!key) {
        return true;
      }
      if (seen[key]) {
        return false;
      }
      seen[key] = true;
      return true;
    });
  }

  // Copy checked/value state from one filter instance onto its duplicates
  function sync_duplicate_filters_from($source_filter, $nav) {
    var $duplicates = find_duplicate_filters($source_filter, $nav).not(
      $source_filter,
    );
    if (!$duplicates.length) {
      return;
    }

    $source_filter
      .find('input[type="checkbox"], input[type="radio"]')
      .each(function () {
        var $src = $(this),
          value = $src.attr("value"),
          checked = $src.prop("checked"),
          type = $src.attr("type");

        $duplicates.each(function () {
          $(this)
            .find('input[type="' + type + '"]')
            .filter(function () {
              return $(this).attr("value") === value;
            })
            .each(function () {
              var $input = $(this),
                $option = $input.closest(".wcpt-option, .wcpt-dropdown-option"),
                $label = $input.closest("label");

              $input.prop("checked", checked);

              if ($option.length) {
                $option.toggleClass("wcpt-active", !!checked);
              }
              if ($label.length) {
                $label.toggleClass("wcpt-active", !!checked);
              }
            });
        });
      });

    // Range / date text inputs (same class names across copies)
    [
      ".wcpt-range-input-min",
      ".wcpt-range-input-max",
      ".wcpt-filter-date-picker--start-date",
      ".wcpt-filter-date-picker--end-date",
    ].forEach(function (sel) {
      var $src_inputs = $source_filter.find(sel);
      if (!$src_inputs.length) {
        return;
      }

      $src_inputs.each(function (i) {
        var val = $(this).val();
        $duplicates.each(function () {
          var $dup_input = $(this).find(sel).eq(i);
          if ($dup_input.length) {
            $dup_input.val(val);
          }
        });
      });
    });
  }

  // apply nav filters
  $("body").on("change", ".wcpt-navigation", navigation_change);
  function navigation_change(e) {
    var $target = $(e.target),
      $container = $target.closest(".wcpt"),
      // Header + left sidebar are nested under .wcpt-navigation-wrapper /
      // .wcpt-nav-main, so they are no longer siblings — collect all of them.
      $nav = $(
        "> .wcpt-navigation, > .wcpt-navigation-wrapper .wcpt-navigation",
        $container,
      );

    // skip search filter options input
    if ($target.closest(".wcpt-search-filter-options").length) {
      return;
    }

    // skip date pickers
    if ($target.closest(".wcpt-filter-date-picker").length) {
      return;
    }

    // taxonomy hierarchy
    if ($target.closest(".wcpt-hierarchy").length) {
      var checked = $target.prop("checked");

      // effect on child terms
      if ($target.hasClass("wcpt-hr-parent-term")) {
        var ct_selector = "input[type=checkbox], input[type=radio]",
          $child_terms = $target
            .closest("label")
            .siblings(".wcpt-hr-child-terms-wrapper")
            .find(ct_selector);
        $child_terms.prop("checked", false);
      }

      // effect on parent terms
      var $ancestors = $target.parents(".wcpt-hr-child-terms-wrapper");
      if ($ancestors.length) {
        $ancestors.each(function () {
          var $parent_term = $(this)
            .siblings("label")
            .find(".wcpt-hr-parent-term");
          $parent_term.prop("checked", false);
        });
      }
    }

    // range filter
    if ($target.closest(".wcpt-range-filter")) {
      // -- number and range inputs shouldn't cause filtering
      if (
        $target.hasClass("wcpt-range-input-min") ||
        $target.hasClass("wcpt-range-input-max") ||
        $target.hasClass("wcpt-range-slider")
      ) {
        // Still sync typed values onto duplicate filter copies
        var $range_source = $target.closest(".wcpt-filter");
        if ($range_source.length) {
          sync_duplicate_filters_from($range_source, $nav);
        }
        return;
      }

      // apply selected radio range onto the range slider inputs
      if ($target.is("input[type=radio]")) {
        var min = $target.attr("data-wcpt-range-min") || "",
          max = $target.attr("data-wcpt-range-max") || "",
          $range_filter = $target.closest(".wcpt-range-filter"),
          $min = $range_filter.find(".wcpt-range-input-min"),
          $max = $range_filter.find(".wcpt-range-input-max"),
          $range_slider = $range_filter.find(".wcpt-range-slider.original");

        // An open end, including "Any", uses the full bound instead of clearing the input.
        if (!min) {
          min = $min.attr("min") || $range_slider.attr("min") || "";
        }
        if (!max) {
          max = $max.attr("max") || $range_slider.attr("max") || "";
        }

        $min.val(min);
        $max.val(max);
        if (!min) {
          min = $range_slider.attr("min");
        }
        if (!max) {
          max = $range_slider.attr("max");
        }

        $range_slider.val(min + "," + max);
      }
    }

    // Keep duplicate copies of the same filter in sync (e.g. header + sidebar).
    // Without this, serialize() still picks up a checked option from the other
    // copy after deselection, so the filter stays applied.
    var $source_filter = $target.closest(".wcpt-filter");
    if ($source_filter.length) {
      sync_duplicate_filters_from($source_filter, $nav);
    }

    // return if current control doesn't trigger immediate filtering
    // -- search
    if ($target.closest(".wcpt-search").length) {
      return;
    }

    // -- nav modal: apply on demand, but keep combobox trigger labels in sync
    var $nav_modal = $target.closest(".wcpt-nav-modal");
    if ($nav_modal.length) {
      nav_filter_feedback($nav_modal.find(".wcpt-navigation"));
      if ($nav_modal.hasClass("wcpt-nav-modal--display-split_view")) {
        nav_modal_refresh_split_dots($nav_modal);
      }
      return;
    }

    // nav clone
    var table_id = $container.attr("id").substring(5),
      $nav_clone = $nav.clone();

    nav_clone_operations($nav_clone);

    // build query
    var query = $("<form>").append($nav_clone).serialize();

    // include column sort
    if (!$(e.target).closest('[data-wcpt-filter="sort_by"]').length) {
      var $table = wcpt_get_container_original_table($container),
        $sortable_headings = $(".wcpt-heading.wcpt-sortable:visible", $table),
        $current_sort_col = $sortable_headings.filter(function () {
          return $(this).find(
            ".wcpt-sorting-icons.wcpt-sorting-asc, .wcpt-sorting-icons.wcpt-sorting-desc",
          ).length;
        });
      if ($current_sort_col.length) {
        var sort_id = $current_sort_col.attr("data-wcpt-sort-id"),
          order = $current_sort_col.find(".wcpt-sorting-icons.wcpt-sorting-asc")
            .length
            ? "ASC"
            : "DESC",
          $sorting_icons = $current_sort_col
            .find(".wcpt-sorting-icons")
            .first(),
          column_orderby = $sorting_icons.attr("data-wcpt-orderby") || "",
          column_meta_key = $sorting_icons.attr("data-wcpt-meta-key") || "",
          column_orderby_attribute =
            $sorting_icons.attr("data-wcpt-orderby-attribute") || "",
          column_orderby_taxonomy =
            $sorting_icons.attr("data-wcpt-orderby-taxonomy") || "";
        // Skip incomplete sort ids (e.g. "column_" with no index) — those
        // produce undefined orderby warnings on the server during filter AJAX.
        if (
          sort_id &&
          sort_id !== "column_" &&
          sort_id.indexOf("column_") === 0
        ) {
          // Prefer explicit heading criteria when available
          if (column_orderby) {
            sort_id = "column_heading";
          }

          query +=
            "&" +
            table_id +
            "_orderby=" +
            sort_id +
            "&" +
            table_id +
            "_order=" +
            order;

          if (column_orderby) {
            query +=
              "&" +
              table_id +
              "_column_orderby=" +
              encodeURIComponent(column_orderby);
            query +=
              "&" +
              table_id +
              "_column_meta_key=" +
              encodeURIComponent(column_meta_key);
            if (column_orderby_attribute) {
              query +=
                "&" +
                table_id +
                "_column_orderby_attribute=" +
                encodeURIComponent(column_orderby_attribute);
            }
            if (column_orderby_taxonomy) {
              query +=
                "&" +
                table_id +
                "_column_orderby_taxonomy=" +
                encodeURIComponent(column_orderby_taxonomy);
            }
          }
        }
      }
    }

    nav_filter_feedback($nav);

    var data = {
      callback: function () {
        attempt_ajax($container, query, false, "filter", e);
      },
      proceed: true,
      event: e,
    };

    $container.trigger("wcpt_after_navigation_change", data);

    if (data.proceed) {
      data.callback();
    }
  }

  function nav_clone_operations($nav_clone) {
    var $reverse_check = $();

    $("[data-wcpt-reverse-value]:not(:checked)", $nav_clone).each(function () {
      var $this = $(this);
      $this.attr("value", $this.attr("data-wcpt-reverse-value"));
      $this.prop("checked", "checked");
      $reverse_check = $reverse_check.add($this.clone());
    });
    $nav_clone = $nav_clone.add($reverse_check);

    // get values from duplicate radio buttons and clean up the names
    $('input[type="radio"]', $nav_clone).each(function () {
      var $this = $(this),
        name = $this.attr("name");

      if (-1 !== name.indexOf("--")) {
        var is_array = name.indexOf("[]");
        name = name.substr(0, name.indexOf("--")) + (is_array ? "[]" : "");
        $this.attr("name", name);
      }
    });

    // remove redundant range values
    $nav_clone.find(".wcpt-range-options-wrapper").each(function () {
      var $this = $(this),
        $min_input = $this.find(".wcpt-range-input-min"),
        $max_input = $this.find(".wcpt-range-input-max"),
        $range_slider = $this.find(".wcpt-range-slider"),
        $filter = $this.closest(".wcpt-filter"),
        $selected_option = $filter.find("input[type=radio]:checked"),
        bound_min = $min_input.attr("min"),
        bound_max =
          $max_input.attr("max") || $max_input.attr("data-wcpt-actual-max");

      var range_is_at_bound = function (bound, current) {
        if (bound === undefined || bound === null || bound === "") {
          return false;
        }
        if (current === undefined || current === null || current === "") {
          return false;
        }
        var bound_number = parseFloat(bound),
          current_number = parseFloat(current);
        return (
          !isNaN(bound_number) &&
          !isNaN(current_number) &&
          bound_number === current_number
        );
      };

      var option_is_full_span = function ($option) {
        if (!$option || !$option.length) {
          return true;
        }
        var opt_min = $option.attr("data-wcpt-range-min") || "",
          opt_max = $option.attr("data-wcpt-range-max") || "";
        // "Any" / empty ends inherit the full permitted span.
        var min_full = !opt_min || range_is_at_bound(bound_min, opt_min);
        var max_full = !opt_max || range_is_at_bound(bound_max, opt_max);
        return min_full && max_full;
      };

      // enforce option selected by user — unless it is the full span
      if ($selected_option.length && $selected_option.attr("value")) {
        if (option_is_full_span($selected_option)) {
          $selected_option.prop("checked", false);
          $min_input.val("");
          $max_input.val("");
          $range_slider.remove();
          return;
        }

        $min_input.val($selected_option.attr("data-wcpt-range-min") || "");
        $max_input.val($selected_option.attr("data-wcpt-range-max") || "");
        return;
      }

      // A handle on the original limit is not a constraint. Clearing it
      // here used to copy the value attribute back, which is the range
      // already applied, so widening back to the full span submitted the
      // old subset and the table did not change.
      $min_input.each(function () {
        var $input = $(this);
        if (range_is_at_bound($input.attr("min"), $input.val())) {
          $input.val("");
        }
      });

      $max_input.each(function () {
        var $input = $(this);
        if (
          range_is_at_bound(
            $input.attr("max") || $input.attr("data-wcpt-actual-max"),
            $input.val(),
          )
        ) {
          $input.val("");
        }
      });

      // Both ends cleared (= full span) — drop any leftover range radio too
      // so option_N does not linger in the query / readable URL.
      if (
        $.trim($min_input.val() || "") === "" &&
        $.trim($max_input.val() || "") === ""
      ) {
        $filter.find("input[type=radio]:checked").prop("checked", false);
      }

      $range_slider.remove();
    });
  }

  function nav_filter_feedback($nav) {
    // Option labels are block-editor HTML. A <div> inside the <span> next to
    // the input is hoisted out by the browser, so copying only that span
    // drops the content the merchant entered. Clone the whole label instead.
    function filter_option_label_nodes($input) {
      if (!$input || !$input.length) {
        return $();
      }
      var $label = $input.closest("label").clone();
      $label.children("input").remove();
      $label.find(".wcpt-count").remove();
      return $label.contents();
    }

    function append_selected_option_heading($filter, $input, label_html) {
      var $label = $filter.find(".wcpt-dropdown-label").first();
      // A plain-text heading has no element child. only_selected hides the
      // first element, which would be the option we are about to insert.
      // Wrap that text so the heading stays the first child and can be hidden.
      if (
        !$label.children().not(".wcpt-radio-op-selected__heading-append").length
      ) {
        var $loose = $label
          .contents()
          .not(".wcpt-radio-op-selected__heading-append");
        if ($loose.length) {
          $loose.wrapAll("<span></span>");
        }
      }

      var $heading_append = $(
        '<div class="wcpt-radio-op-selected__heading-append"></div>',
      );
      if (label_html) {
        $heading_append.append(label_html);
      } else if ($input && $input.length) {
        $heading_append.append(filter_option_label_nodes($input));
      }
      $label.append($heading_append);
    }

    // Header dropdowns + any combobox (incl. nav modal copies outside .wcpt-header).
    var $feedback_filters = $(".wcpt-filter", $nav.filter(".wcpt-header")).add(
      $(".wcpt-filter.wcpt-combobox", $nav),
    );

    $feedback_filters.each(function () {
      var $this = $(this),
        filter = $this.attr("data-wcpt-filter"),
        $filter = $this.closest(".wcpt-filter"),
        format = $this.attr("data-wcpt-heading_format__op_selected"),
        radio =
          $this.find("input[type=radio]").length ||
          $this.hasClass("wcpt-range-filter"),
        checkbox = $this.find("input[type=checkbox]").length,
        $selected = $this.find("input[type=radio]:checked"),
        $checked = $this.find("input[type=checkbox]:checked"),
        checked_count = $checked.length,
        $active_count = $this.find(".wcpt-active-count"),
        radio_permit = false,
        label_append = "",
        $multi_range = $(".wcpt-range-options-wrapper", $filter),
        $multi_range__min = $(
          ".wcpt-range-options-wrapper .wcpt-range-input-min",
          $filter,
        ),
        $multi_range__max = $(
          ".wcpt-range-options-wrapper .wcpt-range-input-max",
          $filter,
        ),
        in_filter_grid = !!$this.closest(".wcpt-ratio-filter_grid").length;

      // Skip options-row filters outside filter grid (counts aren't used there)
      if ($this.hasClass("wcpt-options-row") && !in_filter_grid) {
        return;
      }

      if (
        -1 ==
        $.inArray(filter, [
          "custom_field",
          "attribute",
          "category",
          "taxonomy",
          "price_range",
          "rating",
          "sort_by",
          "results_per_page",
          "on_sale",
          "availability",
          "date_picker",
        ])
      ) {
        return;
      }

      // mark active filters
      var radio_is_constraining =
        $selected.length &&
        $selected.attr("value") &&
        !$selected.closest(".wcpt-default-option").length &&
        !$selected.closest(".wcpt-show-all-option").length;

      if (
        checked_count ||
        radio_is_constraining ||
        ($multi_range.length &&
          ($multi_range__min.val() != $multi_range__min.attr("min") ||
            $multi_range__max.val() != $multi_range__max.attr("max"))) ||
        (filter === "date_picker" &&
          ($(".wcpt-filter-date-picker--start-date", $this).val() ||
            $(".wcpt-filter-date-picker--end-date", $this).val()))
      ) {
        $this.closest(".wcpt-filter").addClass("wcpt-filter--active");
      } else {
        $this.closest(".wcpt-filter").removeClass("wcpt-filter--active");
      }

      // Combobox: show selected label(s) in the trigger (comma-separated when multi)
      if ($this.hasClass("wcpt-combobox")) {
        var $combobox_label = $(
          ".wcpt-filter-heading .wcpt-dropdown-label",
          $this,
        );
        var selection_labels = [];

        $this.find(".wcpt-combobox-selection").remove();
        $this.find(".wcpt-radio-op-selected__heading-append").remove();
        $active_count.remove();

        // Single availability option: the closed control should show the
        // option content from settings, including icons and text elements.
        if (
          filter === "availability" &&
          $this.attr("data-wcpt-availability-mode") === "single"
        ) {
          if (checked_count === 1 && $checked.attr("value")) {
            $this.addClass("wcpt-combobox--has-selection");
            var $selection = $('<span class="wcpt-combobox-selection"></span>');
            $selection.append(filter_option_label_nodes($checked));
            $combobox_label.append($selection);
          } else {
            $this.removeClass("wcpt-combobox--has-selection");
          }
          return;
        }

        var option_label_text = function ($input) {
          // Exclude recount badges and rating star markup from the trigger text.
          var strip = function ($el) {
            return $el
              .clone()
              .find(
                ".wcpt-count, .wcpt-rating-stars, .wcpt-star, .wcpt-icon, svg, i",
              )
              .remove()
              .end()
              .text()
              .replace(/\s+/g, " ")
              .trim();
          };
          var $span = $input.next("span");
          if ($span.length) {
            return strip($span);
          }
          return strip(
            $input.closest("label").clone().children("input").remove().end(),
          );
        };

        if (checkbox) {
          $checked.each(function () {
            var $input = $(this);
            if (!$input.attr("value")) {
              return;
            }
            var label = option_label_text($input);
            if (label) {
              selection_labels.push(label);
            }
          });
        } else if (radio) {
          if (
            $selected.length &&
            $selected.attr("value") &&
            !$selected.closest(".wcpt-show-all-option").length
          ) {
            var radio_label = option_label_text($selected);
            if (radio_label) {
              selection_labels.push(radio_label);
            }
          } else if (
            !$selected.length &&
            (filter == "price_range" ||
              (filter == "custom_field" &&
                $this.attr("data-wcpt-meta-key") === "_price"))
          ) {
            if (
              $(".wcpt-range-input-min", $this).val() !=
                $(".wcpt-range-input-min", $this).attr("min") ||
              $(".wcpt-range-input-max", $this).val() !=
                $(".wcpt-range-input-max", $this).attr("max")
            ) {
              selection_labels.push(
                (wcpt_params.currency_symbol || "") +
                  ($(".wcpt-range-input-min", $this).val() || 0) +
                  " - " +
                  (wcpt_params.currency_symbol || "") +
                  ($(".wcpt-range-input-max", $this).val() || 0),
              );
            }
          } else if (!$selected.length && filter == "custom_field") {
            var cf_min = $(".wcpt-range-input-min", $this).val() || 0,
              cf_max = $(".wcpt-range-input-max", $this).val() || 0;
            if (
              cf_min != $(".wcpt-range-input-min", $this).attr("min") ||
              cf_max != $(".wcpt-range-input-max", $this).attr("max")
            ) {
              selection_labels.push(cf_min + " - " + cf_max);
            }
          }
        } else if (filter === "date_picker") {
          var start_date = $(
              ".wcpt-filter-date-picker--start-date",
              $this,
            ).val(),
            end_date = $(".wcpt-filter-date-picker--end-date", $this).val();
          if (start_date && end_date) {
            selection_labels.push(start_date + " – " + end_date);
          } else if (start_date) {
            selection_labels.push(start_date);
          } else if (end_date) {
            selection_labels.push(end_date);
          }
        }

        // Never keep a numeric badge in the combobox trigger.
        $this
          .find(
            ".wcpt-filter-heading .wcpt-active-count, .wcpt-filter-heading .wcpt-count",
          )
          .remove();

        if (selection_labels.length) {
          $this.addClass("wcpt-combobox--has-selection");
          $combobox_label.append(
            $('<span class="wcpt-combobox-selection"></span>').text(
              selection_labels.join(", "),
            ),
          );
        } else {
          $this.removeClass("wcpt-combobox--has-selection");
        }

        return;
      }

      // modify dropdown heading

      // -- filter grid: radio filters show (0)/(1) count like checkboxes
      if (
        radio &&
        in_filter_grid &&
        filter !== "sort_by" &&
        filter !== "results_per_page"
      ) {
        $this.find(".wcpt-radio-op-selected__heading-append").remove();
        $active_count.remove();

        var radio_count = 0;
        if (
          $selected.length &&
          $selected.attr("value") &&
          !$selected.closest(".wcpt-show-all-option").length
        ) {
          // Non-"show all" option selected
          radio_count = 1;
        } else if (
          $multi_range.length &&
          ($multi_range__min.val() != $multi_range__min.attr("min") ||
            $multi_range__max.val() != $multi_range__max.attr("max"))
        ) {
          radio_count = 1;
        }

        var radio_count_class =
          "wcpt-active-count wcpt-active-count--filter-grid";
        if (!radio_count) {
          radio_count_class += " wcpt-active-count--zero";
        }

        $active_count = $(
          '<span class="' + radio_count_class + '">' + radio_count + "</span>",
        );
        $(
          ".wcpt-filter-heading .wcpt-dropdown-label, .wcpt-filter-heading .wcpt-options-heading",
          $this,
        ).after($active_count);

        // -- radio append option label
      } else if (radio && format !== "only_heading") {
        $this.find(".wcpt-radio-op-selected__heading-append").remove();

        if (
          !$selected.length ||
          !$selected.attr("value") // 'show all' op selected
        ) {
          $this.removeClass("wcpt-radio-op-selected");
        } else {
          // selected and has value
          $this.addClass("wcpt-radio-op-selected");
          radio_permit = true;
        }

        if (!$selected.length && filter == "price_range") {
          var min =
              wcpt_params.currency_symbol +
                $(".wcpt-range-input-min", $this).val() || 0,
            max =
              wcpt_params.currency_symbol +
                $(".wcpt-range-input-max", $this).val() || 0;

          label_append = "<span>" + min + " - " + max + "<span>";

          if (
            $(".wcpt-range-input-min", $this).val() !=
              $(".wcpt-range-input-min", $this).attr("min") ||
            $(".wcpt-range-input-max", $this).val() !=
              $(".wcpt-range-input-max", $this).attr("max")
          ) {
            $this.addClass("wcpt-radio-op-selected");
            radio_permit = true;
          }
        } else if (!$selected.length && filter == "custom_field") {
          var min = $(".wcpt-range-input-min", $this).val() || 0,
            max = $(".wcpt-range-input-max", $this).val() || 0;

          label_append = "<span>" + min + " - " + max + "<span>";

          if (
            min != $(".wcpt-range-input-min", $this).attr("min") ||
            max != $(".wcpt-range-input-max", $this).attr("max")
          ) {
            $this.addClass("wcpt-radio-op-selected");
            radio_permit = true;
          }
        } else if ($selected.length && filter == "sort_by") {
          var $icon = $this.find(".wcpt-dropdown-label > .wcpt-icon");
          if ($icon.length) {
            label_append =
              $icon[0].outerHTML + " " + $selected.next()[0].outerHTML;

            $icon.remove();
          }
        }

        if (radio_permit) {
          append_selected_option_heading($this, $selected, label_append);
        }

        // -- checkbox append selected option count
      } else if (checkbox) {
        $active_count.remove();

        // Availability "single option": one checkbox, heading format is
        // only_selected. The closed dropdown should show that option, not
        // the filter heading or a count.
        if (
          filter === "availability" &&
          $this.attr("data-wcpt-availability-mode") === "single" &&
          format !== "only_heading"
        ) {
          $this.find(".wcpt-radio-op-selected__heading-append").remove();

          if (checked_count === 1 && $checked.attr("value")) {
            $this.addClass("wcpt-radio-op-selected");
            append_selected_option_heading($this, $checked, "");
          } else {
            $this.removeClass("wcpt-radio-op-selected");
          }

          return;
        }

        // In filter grid rows, always show the count (including 0)
        // so empty checkbox dropdowns still read as (0).
        var always_show_count = in_filter_grid;

        if (checked_count || always_show_count) {
          var active_count_class = "wcpt-active-count";
          var active_count_text = checked_count;

          if (always_show_count) {
            active_count_class += " wcpt-active-count--filter-grid";

            if (!checked_count) {
              active_count_class += " wcpt-active-count--zero";
            }
          }

          $active_count = $(
            '<span class="' +
              active_count_class +
              '">' +
              active_count_text +
              "</span>",
          );
          $(
            ".wcpt-filter-heading .wcpt-dropdown-label, .wcpt-filter-heading .wcpt-options-heading",
            $this,
          ).after($active_count);
        }
      }
    });
  }

  window.wcpt_nav_filter_feedback = nav_filter_feedback;

  // submit range by enter
  $("body").on(
    "keyup",
    ".wcpt-range-input-min, .wcpt-range-input-max",
    function (e) {
      var $this = $(this),
        $filters = $this.closest(".wcpt-navigation"),
        code = e.keyCode ? e.keyCode : e.which;

      if (code == 13) {
        var $filter = $this.closest(".wcpt-filter"),
          $container = $this.closest(".wcpt"),
          $nav = $(
            "> .wcpt-navigation, > .wcpt-navigation-wrapper .wcpt-navigation",
            $container,
          );
        if ($filter.length) {
          sync_duplicate_filters_from($filter, $nav);
        }
        $filters.trigger("change");
      }
    },
  );

  // submit range
  $("body").on("click", ".wcpt-range-submit-button", function (e) {
    var $this = $(this),
      $range_wrapper = $this.closest(".wcpt-range-options-wrapper"),
      $min = $(".wcpt-range-input-min", $range_wrapper),
      $max = $(".wcpt-range-input-max", $range_wrapper),
      min_val = parseFloat($min.val()),
      max_val = parseFloat($max.val());

    // ensure max stays greater than min
    if (max_val < min_val) {
      $max.val(min_val);
      $min.val(max_val);
    }

    $this.trigger("change");
  });

  // date picker

  // -- submit
  $("body").on("click", ".wcpt-date-picker-submit-button", function (e) {
    var $this = $(this),
      $filter = $this.closest('[data-wcpt-filter="date_picker"]'),
      $start_date = $(".wcpt-filter-date-picker--start-date", $filter),
      $end_date = $(".wcpt-filter-date-picker--end-date", $filter),
      $filters = $this.closest(".wcpt-navigation"),
      $container = $this.closest(".wcpt"),
      $nav = $(
        "> .wcpt-navigation, > .wcpt-navigation-wrapper .wcpt-navigation",
        $container,
      );

    if ($start_date.val() && $end_date.val()) {
      var start_date = new Date($start_date.val()),
        end_date = new Date($end_date.val());

      if (start_date > end_date) {
        var start_date_val = $start_date.val(),
          end_date_val = $end_date.val();

        $start_date.val(end_date_val);
        $end_date.val(start_date_val);
      }
    }

    if ($filter.length) {
      sync_duplicate_filters_from($filter, $nav);
    }
    $filters.trigger("change");
  });
  // -- -- enter key
  $("body").on("keydown", ".wcpt-filter-date-picker", function (e) {
    if (e.keyCode === 13 || e.which === 13) {
      var $this = $(this),
        $filters = $this.closest(".wcpt-navigation"),
        $filter = $this.closest(".wcpt-filter"),
        $container = $this.closest(".wcpt"),
        $nav = $(
          "> .wcpt-navigation, > .wcpt-navigation-wrapper .wcpt-navigation",
          $container,
        );

      if ($filter.length) {
        sync_duplicate_filters_from($filter, $nav);
      }
      $filters.trigger("change");
    }
  });

  // -- reset
  $("body").on("click", ".wcpt-date-picker-reset-button", function (e) {
    e.preventDefault();

    var $this = $(this),
      $filter = $this.closest('[data-wcpt-filter="date_picker"]'),
      $date_picker = $(".wcpt-filter-date-picker", $filter),
      $filters = $this.closest(".wcpt-navigation"),
      $container = $this.closest(".wcpt"),
      $nav = $(
        "> .wcpt-navigation, > .wcpt-navigation-wrapper .wcpt-navigation",
        $container,
      );

    $date_picker.val("");
    if ($filter.length) {
      sync_duplicate_filters_from($filter, $nav);
    }
    $filters.trigger("change");
  });

  // -- validate
  $("body").on("keyup", ".wcpt-filter-date-picker", function (e) {
    var $this = $(this);
    if (
      $this.val().length > 10 ||
      -1 == $.inArray($this.val()[0], ["1", "2"])
    ) {
      $this.css("border-color", "red");
    } else {
      $this.css("border-color", "");
    }
  });

  // Combobox clear (×) — reset this filter without opening the menu
  $("body").on("click", ".wcpt-combobox-clear", function (e) {
    e.preventDefault();
    e.stopPropagation();

    var $filter = $(this).closest(".wcpt-filter.wcpt-combobox"),
      $nav = $filter.closest(".wcpt-navigation"),
      $container = $filter.closest(".wcpt");

    if (!$filter.length) {
      return;
    }

    // Checkboxes (incl. availability single mode → All)
    $filter
      .find("input[type=checkbox]")
      .prop("checked", false)
      .closest("label.wcpt-active")
      .removeClass("wcpt-active");

    // Radios — prefer "show all" / ALSO / default / empty value
    var $radios = $filter.find("input[type=radio]");
    if ($radios.length) {
      $radios
        .prop("checked", false)
        .closest("label.wcpt-active")
        .removeClass("wcpt-active");

      var $fallback = $filter
        .find(
          ".wcpt-show-all-option input[type=radio], label.wcpt-show-all-option input[type=radio], input[type=radio][value='ALSO'], .wcpt-default-option input[type=radio], input[type=radio][value='']",
        )
        .first();

      if ($fallback.length) {
        $fallback
          .prop("checked", true)
          .closest("label")
          .addClass("wcpt-active");
      }
    }

    // Text / number / date / search (incl. range min/max)
    $filter
      .find(
        "input[type=text], input[type=number], input[type=date], input[type=search]",
      )
      .each(function () {
        var $input = $(this);
        if ($input.hasClass("wcpt-range-input-min")) {
          $input.val($input.attr("min") || "");
        } else if ($input.hasClass("wcpt-range-input-max")) {
          $input.val($input.attr("max") || "");
        } else {
          $input.val("");
        }
      });

    $filter.removeClass("wcpt-open");

    if ($container.length && $nav.length) {
      sync_duplicate_filters_from(
        $filter,
        $(
          "> .wcpt-navigation, > .wcpt-navigation-wrapper .wcpt-navigation",
          $container,
        ),
      );
    }

    var $nav_modal = $filter.closest(".wcpt-nav-modal");
    if ($nav_modal.length) {
      // Modal applies on demand — update chrome only, do not bubble change
      // into page nav (shared radio names / delegated handlers).
      nav_filter_feedback($nav_modal.find(".wcpt-navigation"));
      if ($nav_modal.hasClass("wcpt-nav-modal--display-split_view")) {
        nav_modal_refresh_split_dots($nav_modal);
      }
      return;
    }

    ($nav.length ? $nav : $filter.closest(".wcpt-navigation")).trigger(
      "change",
    );
  });

  // Laptop only. Combo boxes float over the table; a regular dropdown stays as it is.
  function close_open_comboboxes($container) {
    if (!$container || !$container.length || get_device() !== "laptop") {
      return;
    }

    $container.find(".wcpt-combobox.wcpt-open").removeClass("wcpt-open");
  }

  // clear filter
  $("body").on("click", ".wcpt-clear-filter", function (e) {
    var $clear_filter = $(this),
      $target = $(e.target);

    if ($target.closest(".wcpt-dropdown-menu")) {
      var $sub_option = $target.closest(".wcpt-dropdown-option");
    } else {
      $sub_option = false;
    }

    var $container = $clear_filter.closest(".wcpt"),
      filter = $clear_filter.attr("data-wcpt-filter"),
      $navs = $(
        "> .wcpt-navigation, > .wcpt-navigation-wrapper .wcpt-navigation",
        $container,
      ),
      $inputs = $();

    if (filter == "search") {
      var name = $clear_filter.attr("data-wcpt-search-name"),
        $inputs = $('.wcpt-search-input[name="' + name + '"]', $navs);
    } else if (
      filter == "attribute" ||
      filter == "category" ||
      filter == "taxonomy"
    ) {
      var taxonomy = $clear_filter.attr("data-wcpt-taxonomy"),
        term = $clear_filter.attr("data-wcpt-value"),
        $inputs = $navs
          .find(
            '.wcpt-filter[data-wcpt-filter="' +
              filter +
              '"][data-wcpt-taxonomy="' +
              taxonomy +
              '"]',
          )
          .find('input[value="' + term + '"]');
    } else if (filter == "custom_field") {
      var meta_key = $clear_filter.attr("data-wcpt-meta-key"),
        value = $clear_filter.attr("data-wcpt-value"),
        $filter = $navs.find(
          '.wcpt-filter[data-wcpt-filter="' +
            filter +
            '"][data-wcpt-meta-key="' +
            meta_key +
            '"]',
        );

      if ($filter.hasClass("wcpt-range-filter")) {
        $inputs = $filter.find("input");
      } else {
        $inputs = $navs
          .find(
            '.wcpt-filter[data-wcpt-filter="' +
              filter +
              '"][data-wcpt-meta-key="' +
              meta_key +
              '"]',
          )
          .find('input[value="' + value + '"]');
      }
    } else if (filter == "range") {
      var meta_key = $clear_filter.attr("data-wcpt-meta-key");
      $inputs = $navs
        .find('.wcpt-range-filter[data-wcpt-meta-key="' + meta_key + '"]')
        .find("input");
    } else if (filter == "price_range") {
      $inputs = $navs
        .find(
          '.wcpt-filter[data-wcpt-filter="custom_field"][data-wcpt-meta-key="_price"]',
        )
        .find("input");
    } else if (filter == "search") {
      $inputs = $navs.find(
        'input[type=search][data-wcpt-value="' +
          htmlentity($clear_filter.attr("data-wcpt-value")) +
          '"]',
      );
    } else if (filter == "rating") {
      $inputs = $navs
        .find('.wcpt-filter[data-wcpt-filter="rating"]')
        .find("input");
    } else if (filter == "date_picker") {
      var val = $clear_filter.attr("data-wcpt-value"),
        $inputs = $navs
          .find('.wcpt-filter[data-wcpt-filter="date_picker"]')
          .find('input[value="' + val + '"]');
    } else if (filter == "availability") {
      // Reset to All (ALSO): uncheck single-mode checkbox, or select All radio.
      $inputs = $navs
        .find('.wcpt-filter[data-wcpt-filter="availability"]')
        .find("input[type=radio], input[type=checkbox]");
    } else {
      var value = $clear_filter.attr("data-wcpt-value"),
        $inputs = $navs
          .find('.wcpt-filter[data-wcpt-filter="' + filter + '"]')
          .find('input[value="' + value + '"]');
    }

    $inputs
      .filter(":input[type=checkbox], :input[type=radio]")
      .prop("checked", false)
      .closest("label.wcpt-active")
      .removeClass("wcpt-active");

    if (filter == "availability") {
      var $av_filters = $navs.find(
        '.wcpt-filter[data-wcpt-filter="availability"]',
      );
      $av_filters
        .find(
          ".wcpt-show-all-option input[type=radio], input[type=radio][value='ALSO']",
        )
        .first()
        .prop("checked", true)
        .closest("label")
        .addClass("wcpt-active");
      // Single mode: leaving the checkbox unchecked = All
    }

    $inputs
      .filter(
        ":input[type=text], :input[type=number], :input[type=search], :input[type=date]",
      )
      .val(""); // search and range input

    $navs.first().trigger("change");

    close_open_comboboxes($container);

    // remove clear filter
    if (!$clear_filter.siblings(".wcpt-clear-filter").length) {
      $clear_filter.closest(".wcpt-clear-filters-wrapper").remove();
    } else {
      $clear_filter.remove();
    }
  });

  // clear all filters
  $("body").on(
    "click",
    ".wcpt-clear-filters, .wcpt-clear-all-filters, .wcpt-reset",
    function (e) {
      e.preventDefault();
      var $this = $(this),
        $container = $this.closest(".wcpt"),
        query = "",
        append = false,
        purpose = "filter";

      if (!$this.hasClass("wcpt-disabled")) {
        close_open_comboboxes($container);
        attempt_ajax($container, query, append, purpose);
      }
    },
  );

  // sort by column heading
  window.wcpt_column_heading_sort_handler = function (e) {
    var $this = $(this),
      $sorting = $this.find(".wcpt-sorting-icons");

    if ($(e.target).closest(".wcpt-tooltip").length) {
      return;
    }

    if (!$sorting.length) {
      return;
    }

    // maintain scroll left upon column header sorting
    if ($this.closest(".frzTbl").length) {
      var $container = $this.closest(".wcpt"),
        $scrollOverlay = $this
          .closest(".frzTbl-content-wrapper")
          .siblings(".frzTbl-scroll-overlay"),
        scrollLeft = $scrollOverlay[0].scrollLeft;

      $("body").one(
        "after_freeze_table_build",
        "#" + $container.attr("id") + " .frzTbl-table",
        function (e, frzTbl) {
          frzTbl.el.$scrollOverlay[0].scrollLeft = scrollLeft;
        },
      );
    }

    var order = $sorting.hasClass("wcpt-sorting-asc") ? "desc" : "asc",
      sort_id = $this.attr("data-wcpt-sort-id") || "",
      $container = $this.closest(".wcpt"),
      table_id = $container.attr("id").substring(5),
      device = get_device(),
      // Explicit criteria from the heading icons — preferred server-side
      // source of truth (does not rely on column_{index} resolution).
      column_orderby = $sorting.attr("data-wcpt-orderby") || "",
      column_meta_key = $sorting.attr("data-wcpt-meta-key") || "",
      column_orderby_attribute =
        $sorting.attr("data-wcpt-orderby-attribute") || "",
      column_orderby_taxonomy =
        $sorting.attr("data-wcpt-orderby-taxonomy") || "";

    if ($(".wcpt-sorting-" + order + "-icon", $sorting).hasClass("wcpt-hide")) {
      if (
        $(".wcpt-sorting-" + order + "-icon", $sorting)
          .siblings()
          .hasClass("wcpt-active")
      ) {
        return;
      } else {
        order = order == "asc" ? "desc" : "asc";
      }
    }

    // When the heading icons expose explicit sort criteria, use a stable
    // orderby token and send those criteria as the source of truth. This
    // avoids fragile column_{index} resolution (layout / original_index mismatch).
    if (column_orderby) {
      sort_id = "column_heading";
    }

    if (!sort_id || sort_id === "column_") {
      return;
    }

    var query =
      table_id +
      "_orderby=" +
      encodeURIComponent(sort_id) +
      "&" +
      table_id +
      "_order=" +
      order +
      "&" +
      table_id +
      "_device=" +
      device +
      "&" +
      table_id +
      "_paged=1";

    if (column_orderby) {
      query +=
        "&" +
        table_id +
        "_column_orderby=" +
        encodeURIComponent(column_orderby);
      // Always send meta_key key (even empty) so server can clear stale keys
      // when switching away from a custom-field sort.
      query +=
        "&" +
        table_id +
        "_column_meta_key=" +
        encodeURIComponent(column_meta_key);
      if (column_orderby_attribute) {
        query +=
          "&" +
          table_id +
          "_column_orderby_attribute=" +
          encodeURIComponent(column_orderby_attribute);
      }
      if (column_orderby_taxonomy) {
        query +=
          "&" +
          table_id +
          "_column_orderby_taxonomy=" +
          encodeURIComponent(column_orderby_taxonomy);
      }
    }

    attempt_ajax($container, query, true, "column_heading_sort");
  };

  // ajax
  var attempt_ajax = (window.wcpt_attempt_ajax = (
    $container,
    new_query,
    append,
    purpose,
  ) => {
    if (
      purpose === "filter" ||
      purpose === "column_heading_sort" ||
      purpose === "sort" ||
      purpose === "paginate"
    ) {
      window.wcpt_readable_urls_interacted = true;
    }

    const query = build_ajax_query_string(
      $container,
      new_query,
      append,
      purpose,
    );

    // trigger body event to hook in
    var data = {
      query: query,
      $wcpt: $container,
      purpose: purpose,
      proceed: true,
    };

    var prev_nav_query = $container.attr("data-wcpt-nav-query");

    if (prev_nav_query === query) {
      data.proceed = false;
    }

    $("body").trigger("wcpt_before_ajax_query", data);

    $container.attr("data-wcpt-nav-query", data.query);

    if (data.proceed) {
      var requestId = ($container.data("wcpt_ajax_request_id") || 0) + 1;
      $container.data("wcpt_ajax_request_id", requestId);

      // Paginate keeps the existing nav DOM; other purposes replace it.
      if (purpose !== "paginate") {
        start_keep_open_filter_tracking($container, requestId);
      }

      fetch_markup_and_apply_callback(
        $container,
        data.query,
        purpose,
        function (response, $c, p) {
          ajax_success(response, $c, p, requestId);
        },
        requestId,
      );
    } else {
      // Same query short-circuit — release device_switch lock so a stuck
      // loader cannot block later layout passes.
      $container.removeData("wcptDeviceSwitchInFlight");
      if (purpose === "device_switch") {
        $container.data("wcptDeviceSettled", get_device());
      }
    }
  });

  function get_response_container(response) {
    var $response = $(response),
      $responseContainer = $response.filter(".wcpt").first();

    if (!$responseContainer.length) {
      $responseContainer = $response.find(".wcpt").first();
    }

    return $responseContainer.length ? $responseContainer : $response;
  }

  function sync_container_attributes($container, $new_container) {
    if (!$new_container.length || !$new_container[0].attributes) {
      return;
    }

    [...$new_container[0].attributes].forEach((attr) => {
      if (
        attr.nodeName === "class" ||
        attr.nodeName.substr(0, 10) === "data-wcpt-"
      ) {
        $container[0].setAttribute(attr.nodeName, attr.nodeValue);
      }
    });
  }

  function replace_paginated_content($container, $new_container) {
    var $target_scope = $container.find(".wcpt-nav-main").first(),
      $source_scope = $new_container.find(".wcpt-nav-main").first(),
      content_selector = [
        ".wcpt-table-scroll-wrapper-outer",
        ".wcpt-pagination",
        ".wcpt-no-results",
        ".wcpt-in-footer",
        ".wcpt-infinite-scroll-dots",
        ".wcpt-add-selected-to-cart-with-pagination",
        ".wcpt-loading-screen",
      ].join(", "),
      previous_min_height,
      lock_height,
      $fragment;

    if (!$target_scope.length) {
      $target_scope = $container;
    }

    if (!$source_scope.length) {
      $source_scope = $new_container;
    }

    // Keep height while swapping results so the page does not collapse and
    // jump the viewport to the top before the new table is inserted.
    previous_min_height = $target_scope[0].style.minHeight;
    lock_height = $target_scope.outerHeight();
    if (lock_height) {
      $target_scope.css("min-height", lock_height + "px");
    }

    $fragment = $(document.createDocumentFragment());
    $source_scope.children().each(function () {
      var $child = $(this);
      if ($child.is(content_selector)) {
        $fragment.append($child.clone(true, true));
      }
    });

    $target_scope.children(content_selector).remove();
    $target_scope.append($fragment);
    $target_scope.css("min-height", previous_min_height || "");

    // Paginate-only responses keep the outer container; merge variable-switch
    // price/availability templates so variation resets can restore prices.
    if (
      typeof wcpt_util !== "undefined" &&
      wcpt_util.merge_variable_switch_templates_from_response
    ) {
      wcpt_util.merge_variable_switch_templates_from_response(
        $new_container,
        $container,
      );
    }
  }

  // Header pagination lives inside preserved .wcpt-navigation, so update it
  // separately after the footer/table swap on paginate-only responses.
  function update_header_pagination($container, $new_container) {
    var $newPagination = $new_container
      .find(
        ".wcpt-add-selected-to-cart-with-pagination .wcpt-pagination, .wcpt-pagination",
      )
      .first();

    if (!$newPagination.length) {
      return;
    }

    $container.find(".wcpt-navigation .wcpt-pagination").each(function () {
      $(this).replaceWith($newPagination.clone(true, true));
    });
  }

  function replace_result_count_placeholders(template, context) {
    if (typeof template !== "string") {
      return "";
    }

    [
      ["displayed_results", context.displayed_results || 0],
      ["total_results", context.total_results || 0],
      ["first_result", context.first_result || 0],
      ["last_result", context.last_result || 0],
    ].forEach(function (entry) {
      var key = entry[0],
        value = String(entry[1]);

      template = template
        .split("[" + key + "]")
        .join(value)
        .split("[wcpt_" + key + "]")
        .join(value);
    });

    return template;
  }

  function update_result_count($container) {
    var contextAttr = $container.attr("data-wcpt-result-count-context"),
      $resultCounts = $container.find(".wcpt-result-count");

    if (!contextAttr || !$resultCounts.length) {
      return;
    }

    var context = {};
    try {
      context = JSON.parse(contextAttr);
    } catch (e) {
      return;
    }

    $resultCounts.each(function () {
      var $resultCount = $(this);

      $resultCount.removeClass(
        "wcpt-single-result wcpt-no-results wcpt-single-page",
      );

      if (context.html_class) {
        $resultCount.addClass(context.html_class);
      }

      $resultCount
        .find(".wcpt-result-message")
        .text(
          replace_result_count_placeholders(
            $resultCount.attr("data-wcpt-message-template"),
            context,
          ),
        );

      $resultCount
        .find(".wcpt-single-page-message")
        .text(
          replace_result_count_placeholders(
            $resultCount.attr("data-wcpt-single-page-template"),
            context,
          ),
        );

      $resultCount
        .find(".wcpt-single-result-message")
        .text(
          replace_result_count_placeholders(
            $resultCount.attr("data-wcpt-single-result-template"),
            context,
          ),
        );

      $resultCount
        .find(".wcpt-no-results-message")
        .text(
          replace_result_count_placeholders(
            $resultCount.attr("data-wcpt-no-results-template"),
            context,
          ),
        );
    });
  }

  // ajax successful
  function ajax_success(response, $container, purpose, requestId) {
    $container.removeData("wcptDeviceSwitchInFlight");
    var keepOpenState = $container.data("wcpt_keep_open_filters");

    $("body").trigger("wcpt_before_ajax_container_replace", {
      response: response,
      $container: $container,
    });

    // Tag this response for restore; ignore if a newer request already owns state.
    $container.data("wcpt_keep_open_apply_rid", requestId);
    if (keepOpenState && keepOpenState.rid === requestId) {
      // Old filter nodes are about to be destroyed — stop watching them, but
      // keep the open-filter key list for restore after layout.
      disconnect_keep_open_filter_observer($container);
    }

    // replace $container inner html
    var $new_container = get_response_container(response);
    if (purpose === "paginate" && $container.find(".wcpt-navigation").length) {
      replace_paginated_content($container, $new_container);
      update_header_pagination($container, $new_container);
    } else {
      $container.html($new_container.html());
      // Re-open kept menus immediately (no animation) so they don't flash closed
      // during after_every_load; final restore after layout handles sidebar closes.
      restore_keep_open_filters($container, { preserveState: true });
    }

    sync_container_attributes($container, $new_container);
    update_result_count($container);
    $container.data("wcpt_last_ajax_purpose", purpose);

    // Mark this viewport device as settled so after_every_load → layout cannot
    // start another device_switch against a mismatched response/cache entry.
    if (purpose === "device_switch") {
      var desired_device = get_device(),
        $device_outer = $container
          .find(".wcpt-table-scroll-wrapper-outer")
          .first();
      if ($device_outer.length) {
        $device_outer
          .removeClass(
            "wcpt-device-laptop wcpt-device-tablet wcpt-device-phone",
          )
          .addClass("wcpt-device-" + desired_device);
      }
      $container.data("wcptDeviceSettled", desired_device);
    }

    // scroll
    // -- get params
    var sc_attrs_string = $container.attr("data-wcpt-sc-attrs"),
      default_offset = 40,
      sc_attrs =
        sc_attrs_string && sc_attrs_string !== "{}"
          ? JSON.parse(sc_attrs_string)
          : {},
      offset = {
        laptop:
          typeof sc_attrs.laptop_scroll_offset == "undefined" ||
          sc_attrs.laptop_scroll_offset == ""
            ? default_offset
            : sc_attrs.laptop_scroll_offset,
        tablet:
          typeof sc_attrs.tablet_scroll_offset == "undefined" ||
          sc_attrs.tablet_scroll_offset == ""
            ? default_offset
            : sc_attrs.tablet_scroll_offset,
        phone:
          typeof sc_attrs.phone_scroll_offset == "undefined" ||
          sc_attrs.phone_scroll_offset == ""
            ? default_offset
            : sc_attrs.phone_scroll_offset,
      };

    // Scroll after pagination or a filter, and only when the top of the table
    // is outside the viewport.
    var device = wcpt_get_device_2($container);
    if (
      (purpose === "paginate" || purpose === "filter") &&
      (sc_attrs["auto_scroll"] === "true" ||
        sc_attrs[device + "_auto_scroll"] === "true")
    ) {
      var offset = offset[device];

      if (isNaN(offset)) {
        if (typeof offset === "string") {
          // selector
          offset = $(offset).height();
        } else if (typeof offset === "object") {
          // jQuery object
          offset = offset.height();
        }
      }

      var rectTop = $container[0].getBoundingClientRect().top;
      if (rectTop < 0 || rectTop > window.innerHeight) {
        var containerTop = $container.offset().top - parseFloat(offset);
        $("html, body").animate(
          {
            scrollTop: Math.max(0, containerTop),
          },
          200,
        );
      }
    }
  }

  var build_ajax_query_string = (window.wcpt_build_ajax_query_string = (
    $container,
    new_query,
    append,
    purpose,
  ) => {
    var table_id = $container.attr("data-wcpt-table-id");

    if (typeof purpose == "undefined") {
      throw "WCPT: Define AJAX purpose";
    }

    // combine earlier query
    var query = "",
      earlier_query = $container.attr("data-wcpt-query-string");
    if (append && earlier_query) {
      earlier_query = earlier_query.substring(1);
      query = "?";

      $.each(
        $.extend(
          {},
          wcpt_util.parse_query_string(earlier_query),
          wcpt_util.parse_query_string(new_query),
        ),
        function (key, val) {
          if (val !== "undefined") {
            query += key + "=" + encodeURIComponent(val) + "&";
          }
        },
      );
      query = query.substring(0, query.length - 1);
    } else {
      query = "?" + new_query;
    }

    // lazy load
    if (purpose == "lazy_load") {
      query += "&" + window.location.search.substr(1);
    }

    // persist params
    var parsed_params = wcpt_util.parse_query_string(
      window.location.search.substring(1),
    );
    var query_obj = wcpt_util.parse_query_string(query.substring(1));

    if (typeof window.wcpt_persist_params !== "undefined") {
      $.each(wcpt_persist_params, function (index, i) {
        if (
          parsed_params[i] !== "undefined" &&
          typeof parsed_params[i] !== "undefined" &&
          typeof query_obj[i] == "undefined"
        ) {
          query += "&" + i + "=" + parsed_params[i];
        }
      });
    }

    // device
    // A cache shell has no device wrapper. wcpt_get_device_2 then reports
    // laptop and a second device param is appended. PHP keeps that later
    // value, so the build is stored for laptop while the next tablet or
    // phone reload still looks up its own device and rebuilds every time.
    var device = $container.find(".wcpt-table-scroll-wrapper-outer").length
      ? wcpt_get_device_2($container)
      : get_device();

    var query_obj = wcpt_util.parse_query_string(query);
    if (query_obj[table_id + "_device"] !== device) {
      query += "&" + table_id + "_device=" + device;
    }

    // switching device
    if (purpose === "device_switch") {
      // remove column sort
      // first find out if column sort is present
      if (query.indexOf(table_id + "_orderby=column_") !== -1) {
        query = query.replace(
          new RegExp(table_id + "_orderby=column_\\d+", "g"),
          "",
        );
        query = query.replace(
          new RegExp(table_id + "_order=(ASC|DESC)", "g"),
          "",
        );
      }
    }

    // shortcode attributes
    var sc_attrs = get_sc_attrs($container);

    // search - orderby relevance
    var new_query_p = new_query ? wcpt_util.parse_query_string(new_query) : {},
      earlier_query_p = earlier_query
        ? wcpt_util.parse_query_string(earlier_query.substring(1))
        : {},
      search_orderby = sc_attrs.search_orderby ? "search_orderby" : "relevance",
      search_order = sc_attrs.search_order ? "search_order" : "";

    // detect if a new search is taking place in this query
    $.each(new_query_p, function (key, val) {
      if (
        key.indexOf("search") !== -1 &&
        val &&
        earlier_query_p[key] !== val.replace(/\+/g, " ")
      ) {
        // reset search orderby and order
        query +=
          "&" +
          table_id +
          "_orderby=" +
          search_orderby +
          "&" +
          table_id +
          "_order=" +
          search_order;
        return false;
      }
    });

    // flag table has been filtered
    if (purpose == "filter") {
      query += "&" + table_id + "_filtered=true";
    }

    // coming from shop?
    if (parsed_params[table_id + "_from_shop"]) {
      query += "&" + table_id + "_from_shop=true";
    }

    // add shortcode attributes
    if (!$.isEmptyObject(sc_attrs)) {
      // applying fix % conflict with % -> %25
      // query += '&' + table_id + '_sc_attrs=' + encodeURIComponent( _sc_attrs.replaceAll('%', '%25') );
      query +=
        "&" +
        table_id +
        "_sc_attrs=" +
        encodeURIComponent(JSON.stringify(sc_attrs));
    }

    if (purpose === "paginate") {
      query += "&wcpt_paginate_only=1";
    }

    return query;
  });

  function get_sc_attrs($container) {
    var _sc_attrs = $container.attr("data-wcpt-sc-attrs"),
      sc_attrs = _sc_attrs && _sc_attrs !== "{}" ? JSON.parse(_sc_attrs) : {};
    return sc_attrs;
  }

  function get_column_layout_source_map($container) {
    var raw = $container.attr("data-wcpt-column-layout-source-map");
    if (!raw || raw === "{}") return {};
    try {
      return JSON.parse(raw);
    } catch (e) {
      return {};
    }
  }

  function get_layout_source_for_device(layoutMap, device) {
    if (!layoutMap || typeof layoutMap !== "object") return device;
    return layoutMap[device] ? layoutMap[device] : device;
  }

  // get device based on device column container being displayed
  function wcpt_get_device_2($container) {
    var device = "laptop",
      // Single-device container system: device wrapper should always exist.
      // Avoid :visible here to prevent timing/CSS interactions causing
      // an incorrect "current device" and triggering unnecessary reloads.
      $scroll_outer = $container
        .find(".wcpt-table-scroll-wrapper-outer")
        .first();

    if ($scroll_outer.length) {
      if ($scroll_outer.hasClass("wcpt-device-phone")) {
        device = "phone";
      } else if ($scroll_outer.hasClass("wcpt-device-tablet")) {
        device = "tablet";
      }
    } else if ($("body").hasClass("wcpt-nav-modal-on")) {
      device = $(".wcpt-nav-modal").attr("data-wcpt-device");
    } else if (
      $(
        ".wcpt-required-but-missing-nav-filter-message, .wcpt-no-results",
        $container,
      ).length
    ) {
      device = $(
        ".wcpt-required-but-missing-nav-filter-message, .wcpt-no-results",
        $container,
      ).attr("data-wcpt-device");
    }

    return device;
  }

  // request markup from sever and apply callback
  var fetch_markup_and_apply_callback =
    (window.wcpt_fetch_markup_and_apply_callback = (
      $container,
      query,
      purpose,
      callback,
      requestId,
    ) => {
      var table_id = $container.attr("data-wcpt-table-id"),
        sc_attrs = wcpt_util.get_sc_attrs($container);

      // prep url
      var url =
          wcpt_params.wc_ajax_url.replace("%%endpoint%%", "wcpt_ajax") +
          "&" +
          query.slice(1),
        data = {
          wcpt_encrypted_attrs: wcpt_util.get_encrypted_attrs($container),
          id: table_id, // @TODO -- remove this
        };

      // reload if ajax is disabled
      if (sc_attrs.disable_ajax && sc_attrs.disable_ajax !== "false") {
        var wcpt_redirect_params = {
          $container: $container,
          query: query,
          base_url: window.location.href.split("?")[0],
          purpose: purpose,
          proceed: true,
        };
        $("body").trigger("wcpt_before_nav_redirect", wcpt_redirect_params);
        if (wcpt_redirect_params.proceed) {
          window.location.href = wcpt_redirect_params.base_url + "?" + query;
        }
        return;
      }

      // allow table from cache @TODO -- convert to query param
      // device_switch must not reuse cache: a wrong-device hit re-enters layout
      // synchronously (layout → cache → after_every_load → layout) and overflows.
      var permit_cache =
        purpose !== "refresh_table" &&
        purpose !== "device_switch" &&
        typeof WavePlayer === "undefined";

      if (
        // use cache
        permit_cache &&
        window.wcpt_cache.exist(query)
      ) {
        callback(window.wcpt_cache.get(query), $container, purpose);
        $container.data("wcpt_last_ajax_purpose", purpose);
        after_every_load($container);
        $container.removeClass("wcpt-loading");
        return;
      } else {
        // else AJAX
        $.ajax({
          url: url,
          method: "POST",
          beforeSend: function () {
            $container.addClass("wcpt-loading");
            $container.trigger("wcpt_before_ajax");
            return true;
          },
          data: data,
        }).done(function (response) {
          var latestId = $container.data("wcpt_ajax_request_id");

          // A newer filter change is already in flight. Applying this response
          // would rebuild the combobox closed, then the newer response would
          // open it again. Keep the current menu until the latest result lands.
          if (requestId != null && latestId != null && requestId !== latestId) {
            if (response && response.indexOf("wcpt-table") !== -1) {
              window.wcpt_cache.set(query, response);
            }
            return;
          }

          // success
          if (response && response.indexOf("wcpt-sbc-busy") !== -1) {
            // Another cache build is using the server. Keep the current shell.
            // success
          } else if (response && response.indexOf("wcpt-table") !== -1) {
            window.wcpt_cache.set(query, response); // update cache
            callback(window.wcpt_cache.get(query), $container, purpose);
            $container.data("wcpt_last_ajax_purpose", purpose);
            after_every_load($container);

            // fail
          } else {
            var keepOpenState;
            console.log("wcpt notice: query fail");
            // Don't wipe a newer in-flight request's keep-open state.
            keepOpenState = $container.data("wcpt_keep_open_filters");
            if (
              requestId != null &&
              keepOpenState &&
              keepOpenState.rid === requestId
            ) {
              clear_keep_open_filters($container);
            }
          }

          $container.removeClass("wcpt-loading");
        });
      }
    });

  // variable product modal form
  //-- close modal
  $("body").on("click", ".wcpt-modal, .wcpt-close-modal", function (e) {
    var $target = $(e.target),
      $modal = $(this).closest(".wcpt-modal");
    if (
      $target.hasClass("wcpt-modal") ||
      $target.closest(".wcpt-close-modal").length
    ) {
      $modal.trigger("wcpt_close");
    }
  });

  window.wcpt_update_cart_items = function (cart) {
    var cart_products = {},
      total = 0;
    $.each(cart, function (key, item) {
      if (!cart_products[item.product_id]) {
        cart_products[item.product_id] = 0;
      }

      if (item.variation_id && !cart_products[item.variation_id]) {
        cart_products[item.variation_id] = 0;
      }

      cart_products[item.product_id] += item.quantity;

      if (item.variation_id) {
        cart_products[item.variation_id] += item.quantity;
      }

      total += item.quantity;
    });

    // -- update each product row
    $(".wcpt-row").each(function () {
      var $this = $(this),
        id = $this.attr("data-wcpt-variation-id")
          ? $this.attr("data-wcpt-variation-id")
          : $this.attr("data-wcpt-product-id"),
        qty = cart_products[id] ? cart_products[id] : 0,
        $badge = $this.find(
          ".wcpt-button:not(.wcpt-request-quote-button) .wcpt-cart-badge-number",
        ),
        $remove = $this.find(".wcpt-remove");

      $this.attr("data-wcpt-in-cart", qty);

      if (qty) {
        add_count_badge_to_button(qty, $badge.closest(".wcpt-button"));
      } else {
        $badge.text("");
      }
    });
  };

  // anchor tag
  $("body").on("click touchstart", "[data-wcpt-href]", function () {
    window.location = $(this).attr("data-wcpt-href");
  });

  // Sidebar "Buttons" filters use the same heading chevron as dropdown accordions.
  // Not .wcpt-dropdown, so the shared dropdown toggler never sees them.
  $("body").on(
    "click",
    ".wcpt-left-sidebar .wcpt-filter.wcpt-options-as-buttons > .wcpt-filter-heading",
    function (e) {
      if (
        $(e.target).closest(".wcpt-tooltip, a, button, input, label").length
      ) {
        return;
      }

      $(this).closest(".wcpt-filter").toggleClass("wcpt-open wcpt-filter-open");
    },
  );

  // accordion
  //-- filters
  // $('body').on('click', '.wcpt-left-sidebar .wcpt-filter > .wcpt-filter-heading', function(e){
  //   if( $(e.target).closest('.wcpt-tooltip').length ){
  //     return;
  //   }

  //   var $this = $(this),
  //       $filter = $this.closest('.wcpt-filter');
  //   $filter.toggleClass('wcpt-filter-open wcpt-open');
  // })
  // //-- filter clicked directly outside of heading
  // $('body').on('click', '.wcpt-left-sidebar .wcpt-filter:not(.wcpt-filter-open)', function(e){
  //   var $this = $(this);
  //   if( e.target === this ){
  //     $this.addClass('wcpt-filter-open');
  //   }
  // })
  //-- taxonomy parent
  $("body").on(
    "click",
    ".wcpt-filter-hierarchy-accordion__trigger",
    function (e) {
      var $this = $(this);
      $this
        .closest(".wcpt-filter-hierarchy-accordion")
        .toggleClass("wcpt-filter-hierarchy-accordion--open");
      e.stopPropagation();
      return false;
    },
  );

  /**
   * Assign nav filter options into fixed column wrappers once.
   * Expanding hierarchy trees must not reflow items into other columns.
   */
  function wcpt_layout_nav_filter_option_columns($root) {
    if (!$root || !$root.length) {
      return;
    }

    var $filters = $root.find(".wcpt-filter[class*='wcpt-option-columns-']");
    if ($root.is(".wcpt-filter[class*='wcpt-option-columns-']")) {
      $filters = $filters.add($root);
    }

    $filters.each(function () {
      var $filter = $(this),
        match = (this.className || "").match(/wcpt-option-columns-(\d+)/),
        colCount = match ? parseInt(match[1], 10) : 1,
        $menu,
        $existing,
        $stray,
        $items,
        $wrap,
        columns,
        perCol,
        c;

      if (colCount < 2) {
        return;
      }

      // Buttons use CSS grid for columns — no JS column wrappers / dividers.
      if ($filter.hasClass("wcpt-options-as-buttons")) {
        return;
      }

      $menu = $filter
        .children(".wcpt-hierarchy, .wcpt-dropdown-menu, .wcpt-options")
        .first();
      if (!$menu.length) {
        return;
      }
      if ($menu.children(".wcpt-search-filter-option-set").length) {
        $menu = $menu.children(".wcpt-search-filter-option-set");
      }

      $existing = $menu.children(".wcpt-nav-filter-option-columns");
      if ($existing.length) {
        $stray = $menu
          .children(
            ".wcpt-nav-filter-option-branch, .wcpt-option, .wcpt-dropdown-option, .wcpt-nav-redirect-option",
          )
          .not(
            ".wcpt-show-all-option, .wcpt-term-ancestor, .wcpt-show-more-hidden",
          );

        // Already laid out — leave alone so accordion open/close stays stable.
        if (!$stray.length) {
          return;
        }

        // Fresh options appeared outside the wrap (e.g. AJAX replace) — rebuild.
        $existing
          .children(".wcpt-nav-filter-option-column")
          .children()
          .appendTo($menu);
        $existing.remove();
      }

      $items = $menu
        .children(
          ".wcpt-nav-filter-option-branch, .wcpt-option, .wcpt-dropdown-option, .wcpt-nav-redirect-option",
        )
        .not(
          ".wcpt-show-all-option, .wcpt-term-ancestor, .wcpt-show-more-hidden",
        );

      if ($items.length < 2) {
        return;
      }

      $wrap = $('<div class="wcpt-nav-filter-option-columns"></div>');
      columns = [];
      for (c = 0; c < colCount; c++) {
        if (c > 0) {
          $wrap.append(
            $(
              '<div class="wcpt-nav-filter-option-column-divider" aria-hidden="true"></div>',
            ),
          );
        }
        columns.push($('<div class="wcpt-nav-filter-option-column"></div>'));
        $wrap.append(columns[c]);
      }

      // Top-to-bottom in column 1, then column 2, etc.
      perCol = Math.ceil($items.length / colCount);
      $items.each(function (index) {
        var colIndex = Math.min(Math.floor(index / perCol), colCount - 1);
        columns[colIndex].append(this);
      });

      $menu.append($wrap);
    });
  }

  var wcpt_show_more_item_selector =
    ".wcpt-nav-filter-option-branch, .wcpt-option, .wcpt-dropdown-option, .wcpt-nav-redirect-option";

  function wcpt_show_more_menus($root) {
    var $menus = $root.find("[data-wcpt-show-more]");
    if ($root.is("[data-wcpt-show-more]")) {
      $menus = $menus.add($root);
    }
    return $menus;
  }

  function wcpt_show_more_list($menu) {
    var $set = $menu.children(".wcpt-search-filter-option-set");
    return $set.length ? $set : $menu;
  }

  function wcpt_unwrap_show_more_columns($menu) {
    $menu.find(".wcpt-nav-filter-option-columns").each(function () {
      var $existing = $(this),
        $parent = $existing.parent();
      $existing
        .children(".wcpt-nav-filter-option-column")
        .children()
        .appendTo($parent);
      $existing.remove();
    });
  }

  function wcpt_show_more_units($menu) {
    return $menu.find(wcpt_show_more_item_selector).filter(function () {
      return (
        $(this).parentsUntil($menu, wcpt_show_more_item_selector).length === 0
      );
    });
  }

  function wcpt_show_more_item_is_filtered_out($item) {
    if ($item.hasClass("wcpt-disabled-by-dynamic-filter")) {
      return true;
    }
    // A closed accordion or another device's copy hides the whole list.
    // Those options are still real options. Only skip an option the adaptive
    // filter hid on its own.
    if (
      $item.parents().filter(function () {
        return (
          this.style.display === "none" || $(this).css("display") === "none"
        );
      }).length
    ) {
      return false;
    }
    return (
      $item.css("display") === "none" &&
      !$item.hasClass("wcpt-show-more-hidden")
    );
  }

  function wcpt_show_more_item_is_selected($item) {
    return (
      $item.hasClass("wcpt-active") ||
      $item.find("input:checked, .wcpt-active").length > 0
    );
  }

  function wcpt_mark_show_more_items($menu) {
    var limit = parseInt($menu.attr("data-wcpt-show-more"), 10),
      expanded = $menu.hasClass("wcpt-show-more-expanded"),
      countable = 0;

    if (!limit || limit < 1) {
      limit = 7;
    }

    wcpt_unwrap_show_more_columns($menu);
    $menu.find(".wcpt-filter-show-more").remove();

    wcpt_show_more_units($menu).each(function () {
      var $item = $(this);
      $item.removeClass("wcpt-show-more-hidden").css("display", "");

      if (
        $item.hasClass("wcpt-show-all-option") ||
        $item.find(".wcpt-show-all-option").length ||
        wcpt_show_more_item_is_filtered_out($item)
      ) {
        return;
      }

      countable += 1;
      if (
        !expanded &&
        countable > limit &&
        !wcpt_show_more_item_is_selected($item)
      ) {
        $item.addClass("wcpt-show-more-hidden").css("display", "none");
      }
    });

    $menu.data("wcpt-show-more-countable", countable);
  }

  function wcpt_place_show_more_button($menu) {
    var countable = $menu.data("wcpt-show-more-countable"),
      limit = parseInt($menu.attr("data-wcpt-show-more"), 10),
      expanded = $menu.hasClass("wcpt-show-more-expanded"),
      $button;

    wcpt_show_more_list($menu).children(".wcpt-filter-show-more").remove();
    if (!limit || limit < 1) {
      limit = 7;
    }
    if (!countable || countable <= limit) {
      return;
    }

    $button = $('<a href="#" class="wcpt-filter-show-more"></a>');
    $button.text(
      expanded
        ? $menu.attr("data-wcpt-show-less-label") || "- Show less"
        : $menu.attr("data-wcpt-show-more-label") || "+ Show more",
    );
    $button.attr("aria-expanded", expanded ? "true" : "false");
    wcpt_show_more_list($menu).append($button);
  }

  function wcpt_refresh_nav_filter_show_more($root) {
    if (!$root || !$root.length) {
      return;
    }

    wcpt_show_more_menus($root).each(function () {
      wcpt_mark_show_more_items($(this));
    });
    wcpt_layout_nav_filter_option_columns($root);
    wcpt_show_more_menus($root).each(function () {
      wcpt_place_show_more_button($(this));
    });
  }

  window.wcpt_refresh_nav_filter_show_more = wcpt_refresh_nav_filter_show_more;

  $("body").on("wcpt_after_every_load", ".wcpt", function () {
    wcpt_refresh_nav_filter_show_more($(this));
  });

  $("body").on("click", ".wcpt-filter-show-more", function (e) {
    var $menu = $(this).closest("[data-wcpt-show-more]");
    e.preventDefault();
    e.stopPropagation();
    $menu.toggleClass("wcpt-show-more-expanded");
    wcpt_refresh_nav_filter_show_more($menu.closest(".wcpt-filter"));
  });

  function nav_modal_resolve_display_mode($button, $wcpt) {
    var mode = ($button.attr("data-wcpt-filter-modal-display") || "").trim();
    if (!mode) {
      mode = (
        $wcpt.find(".wcpt-rn-filter").first().attr("data-wcpt-filter-modal-display") ||
        ""
      ).trim();
    }
    if (!mode && typeof wcpt_params !== "undefined") {
      mode = (wcpt_params.nav_modal_filter_layout || "").trim();
    }
    if (["dropdown", "combobox", "split_view"].indexOf(mode) === -1) {
      mode = "dropdown";
    }
    return mode;
  }

  function nav_modal_strip_combobox($nav_modal) {
    $nav_modal.find(".wcpt-filter.wcpt-combobox").each(function () {
      var $filter = $(this),
        $combo_label = $filter.children(".wcpt-combobox-label").first(),
        $trigger_label = $filter
          .find("> .wcpt-filter-heading .wcpt-dropdown-label")
          .first();

      if ($trigger_label.length) {
        if ($combo_label.length) {
          $trigger_label.empty().append($combo_label.contents());
        } else {
          $trigger_label
            .find(".wcpt-combobox-placeholder, .wcpt-combobox-selection")
            .remove();
        }
      }

      $combo_label.remove();
      $filter
        .find(
          ".wcpt-combobox-placeholder, .wcpt-combobox-selection, .wcpt-combobox-clear",
        )
        .remove();
      $filter.removeClass("wcpt-combobox wcpt-combobox--has-selection");
    });
  }

  function nav_modal_force_combobox($nav_modal) {
    var $clear_proto = $nav_modal.find(".wcpt-combobox-clear").first();
    if (!$clear_proto.length) {
      $clear_proto = $(".wcpt-combobox-clear").first();
    }

    $nav_modal
      .find(".wcpt-filter.wcpt-dropdown:not(.wcpt-options-as-buttons)")
      .each(function () {
        var $filter = $(this),
          $heading = $filter.children(".wcpt-filter-heading").first(),
          $label = $heading
            .find(".wcpt-dropdown-label, .wcpt-options-heading")
            .first();

        if (!$heading.length || !$label.length) {
          return;
        }

        if (!$filter.hasClass("wcpt-combobox")) {
          var heading_html = $label.html(),
            $combo_label = $filter.children(".wcpt-combobox-label").first();

          if (!$combo_label.length && $.trim($label.text())) {
            $combo_label = $('<div class="wcpt-combobox-label"></div>');
            $combo_label.html(heading_html);
            $combo_label.insertBefore($heading);
          }

          $label
            .empty()
            .append(
              $(
                '<span class="wcpt-combobox-placeholder"></span>',
              ).text("Select..."),
            );

          if (!$heading.find(".wcpt-combobox-clear").length) {
            var $clear = $clear_proto.length
              ? $clear_proto.clone(false, false)
              : $(
                  '<span class="wcpt-icon wcpt-icon-x wcpt-combobox-clear" title="Clear"></span>',
                );
            var $chevron = $heading
              .children(".wcpt-icon-chevron-down")
              .first();
            if ($chevron.length) {
              $clear.insertBefore($chevron);
            } else {
              $heading.append($clear);
            }
          }

          $filter.addClass("wcpt-combobox");
        }
      });
  }

  // Range / price sliders showing the full permitted span are not "in use".
  function range_inputs_at_full_span($filter) {
    var $min = $filter.find(".wcpt-range-input-min").first(),
      $max = $filter.find(".wcpt-range-input-max").first();

    if (!$min.length && !$max.length) {
      return false;
    }

    var $wrapper = $filter.find(".wcpt-range-input-wrapper").first(),
      min_bound =
        $min.attr("min") ||
        ($wrapper.length ? $wrapper.attr("data-wcpt-min") : "") ||
        "",
      max_bound =
        $max.attr("max") ||
        $max.attr("data-wcpt-actual-max") ||
        ($wrapper.length ? $wrapper.attr("data-wcpt-max") : "") ||
        "",
      min_val = $.trim($min.val() || ""),
      max_val = $.trim($max.val() || "");

    if (min_val === "" && max_val === "") {
      return true;
    }

    var same_number = function (a, b) {
      if (a === "" || b === "" || a === undefined || b === undefined) {
        return false;
      }
      var an = parseFloat(a),
        bn = parseFloat(b);
      return !isNaN(an) && !isNaN(bn) && an === bn;
    };

    var min_at_edge = min_val === "" || same_number(min_val, min_bound);
    var max_at_edge = max_val === "" || same_number(max_val, max_bound);
    return min_at_edge && max_at_edge;
  }

  function nav_modal_filter_has_selection($filter) {
    if (
      $filter.is('[data-wcpt-filter="results_per_page"]') ||
      $filter.find('[data-wcpt-filter="results_per_page"]').length
    ) {
      return false;
    }

    // Full-span range / price is the default state — no selection dot.
    if (
      $filter.find(".wcpt-range-input-min, .wcpt-range-input-max").length &&
      range_inputs_at_full_span($filter)
    ) {
      return false;
    }

    if ($filter.find("input[type=checkbox]:checked").length) {
      return true;
    }

    var $radio = $filter.find("input[type=radio]:checked").first();
    if ($radio.length) {
      var val = $radio.val();
      if (
        val &&
        val !== "ALSO" &&
        !$radio.closest(".wcpt-show-all-option, .wcpt-default-option").length
      ) {
        return true;
      }
    }

    if (
      $filter.find(
        "input[type=text], input[type=search], input[type=date], input[type=number]",
      ).filter(function () {
        var $input = $(this);
        if (
          $input.hasClass("wcpt-range-input-min") ||
          $input.hasClass("wcpt-range-input-max") ||
          $input.hasClass("wcpt-range-slider")
        ) {
          return false;
        }
        return $.trim($input.val() || "") !== "";
      }).length
    ) {
      return true;
    }

    return false;
  }

  function nav_modal_refresh_split_dots($nav_modal) {
    if (
      !$nav_modal ||
      !$nav_modal.length ||
      $nav_modal.data("wcptSplitDotsRefreshing")
    ) {
      return;
    }

    $nav_modal.data("wcptSplitDotsRefreshing", true);

    try {
      var apply_el = $nav_modal.find(".wcpt-nm-apply").get(0),
        apply_bg = "#2196f3";

      if (apply_el && window.getComputedStyle) {
        var computed = window.getComputedStyle(apply_el).backgroundColor;
        if (
          computed &&
          computed !== "rgba(0, 0, 0, 0)" &&
          computed !== "transparent"
        ) {
          apply_bg = computed;
        }
      }

      $nav_modal[0].style.setProperty("--wcpt-nm-apply-background", apply_bg);

      $nav_modal.find(".wcpt-nm-split-nav-item").each(function () {
        var $item = $(this),
          index = $item.attr("data-wcpt-split-index"),
          $panel = $nav_modal.children().length
            ? $nav_modal.find(
                '.wcpt-nm-split-panel[data-wcpt-split-index="' +
                  String(index).replace(/"/g, "") +
                  '"]',
              )
            : $(),
          has = nav_modal_filter_has_selection($panel),
          $dot = $item.children(".wcpt-nm-split-dot");

        $item.toggleClass("wcpt-nm-split-nav-item--has-selection", has);
        if ($dot.length) {
          $dot[0].style.backgroundColor = apply_bg;
        }
      });
    } finally {
      $nav_modal.data("wcptSplitDotsRefreshing", false);
    }
  }

  function nav_modal_build_split_view($nav_modal) {
    var $filters_wrap = $nav_modal.find(".wcpt-nm-filters").first();
    if (!$filters_wrap.length) {
      return;
    }

    var $children = $filters_wrap.children(
      ".wcpt-filter, .wcpt-search-wrapper",
    );
    if (!$children.length) {
      return;
    }

    var $nav_list = $('<div class="wcpt-nm-split-nav" role="tablist"></div>'),
      $panels = $('<div class="wcpt-nm-split-panels"></div>'),
      first_selected = -1;

    $children.each(function (index) {
      var $child = $(this),
        is_search = $child.hasClass("wcpt-search-wrapper"),
        label_text = "";

      if (is_search) {
        // Prefer the search heading ("Search books"), not the placeholder.
        var $search_heading = $child
          .find(".wcpt-search-heading")
          .first()
          .clone();
        $search_heading.find(".wcpt-icon, svg").remove();
        label_text = $.trim($search_heading.text());
        if (!label_text) {
          label_text = "Search";
        }
      } else {
        var $combo_label = $child.children(".wcpt-combobox-label").first();
        if ($combo_label.length && $.trim($combo_label.text())) {
          label_text = $.trim($combo_label.text());
        } else {
          var $heading_label = $child
            .find(
              "> .wcpt-filter-heading .wcpt-dropdown-label, > .wcpt-filter-heading .wcpt-options-heading",
            )
            .first()
            .clone();
          $heading_label
            .find(
              ".wcpt-combobox-placeholder, .wcpt-combobox-selection, .wcpt-radio-op-selected__heading-append, .wcpt-active-count, .wcpt-count, .wcpt-icon",
            )
            .remove();
          label_text = $.trim($heading_label.text());
        }
        if (!label_text) {
          label_text = $child.attr("data-wcpt-filter") || "Filter";
          label_text = label_text.replace(/_/g, " ");
        }
      }

      var $nav_item = $(
        '<span class="wcpt-nm-split-nav-item" role="tab" tabindex="0"></span>',
      );
      $nav_item.attr("data-wcpt-split-index", index);
      $nav_item.append(
        $('<span class="wcpt-nm-split-nav-label"></span>').text(label_text),
      );
      $nav_item.append('<span class="wcpt-nm-split-dot" aria-hidden="true"></span>');

      $child
        .addClass("wcpt-nm-split-panel")
        .attr("data-wcpt-split-index", index)
        .removeClass("wcpt-open wcpt-filter-open");

      if (!is_search) {
        // Options stay visible in the right pane (no accordion toggle).
        $child.addClass("wcpt-open wcpt-filter-open");
      }

      if (first_selected < 0 && nav_modal_filter_has_selection($child)) {
        first_selected = index;
      }

      $nav_list.append($nav_item);
      $panels.append($child);
    });

    $filters_wrap
      .empty()
      .addClass("wcpt-nm-filters--split")
      .append($nav_list)
      .append($panels);

    function activate_split(index) {
      $nav_list
        .find(".wcpt-nm-split-nav-item")
        .removeClass("wcpt-nm-split-nav-item--active")
        .attr("aria-selected", "false");
      $panels
        .children(".wcpt-nm-split-panel")
        .removeClass("wcpt-nm-split-panel--active");

      $nav_list
        .find(
          '.wcpt-nm-split-nav-item[data-wcpt-split-index="' + index + '"]',
        )
        .addClass("wcpt-nm-split-nav-item--active")
        .attr("aria-selected", "true");
      $panels
        .children(
          '.wcpt-nm-split-panel[data-wcpt-split-index="' + index + '"]',
        )
        .addClass("wcpt-nm-split-panel--active");
    }

    $nav_list.on("click", ".wcpt-nm-split-nav-item", function () {
      activate_split($(this).attr("data-wcpt-split-index"));
    });
    $nav_list.on("keydown", ".wcpt-nm-split-nav-item", function (e) {
      if (e.key !== "Enter" && e.key !== " " && e.keyCode !== 13 && e.keyCode !== 32) {
        return;
      }
      e.preventDefault();
      activate_split($(this).attr("data-wcpt-split-index"));
    });

    activate_split(0);
    nav_modal_refresh_split_dots($nav_modal);

    // change only — input would re-enter on every keystroke / range drag
    $nav_modal.on(
      "change.wcptSplitDots",
      ".wcpt-nm-split-panel input, .wcpt-nm-split-panel select, .wcpt-nm-split-panel textarea",
      function () {
        nav_modal_refresh_split_dots($nav_modal);
      },
    );
  }

  // nav modal
  function nav_modal(e) {
    var $button = $(e.target).closest(".wcpt-rn-button"),
      modal_type = $button.attr("data-wcpt-modal"),
      $wcpt = $button.closest(".wcpt"),
      wcpt_id = $wcpt.attr("id"),
      $nav_modal = $($wcpt.find(".wcpt-nav-modal-tpl").html()),
      display_mode = nav_modal_resolve_display_mode($button, $wcpt),
      // Header + sidebar may both contain the same filters — keep one of each
      $filters = dedupe_nav_elements(
        $wcpt.find(".wcpt-filter").not('[data-wcpt-filter="sort_by"]'),
      ),
      // Responsive Search slot keeps search outside the modal
      $search = $wcpt.find(".wcpt-responsive-search").length
        ? $()
        : dedupe_nav_elements($wcpt.find(".wcpt-search-wrapper")),
      $sort = dedupe_nav_elements(
        $wcpt.find('[data-wcpt-filter="sort_by"].wcpt-filter'),
      ),
      radios = {};

    $(".wcpt-nm-sort-placeholder", $nav_modal).replaceWith($sort.clone());
    $(".wcpt-nm-filters-placeholder", $nav_modal).replaceWith(
      $search.clone().add($filters.clone()),
    );

    if (modal_type == "sort") {
      // Sort modal keeps the classic list UI — ignore filter layout setting
      display_mode = "dropdown";
      $nav_modal.addClass("wcpt-show-sort").removeClass("wcpt-show-filters");
    } else {
      // filter
      $nav_modal.addClass("wcpt-show-filters").removeClass("wcpt-show-sort");
    }

    $nav_modal
      .removeClass(
        "wcpt-nav-modal--display-dropdown wcpt-nav-modal--display-combobox wcpt-nav-modal--display-split_view",
      )
      .addClass("wcpt-nav-modal--display-" + display_mode)
      .attr("data-wcpt-filter-modal-display", display_mode);

    // record radios
    $wcpt.find("input[type=radio]:checked").each(function () {
      var $this = $(this);
      radios[$this.attr("name")] = $this.val();
    });
    $nav_modal.data("wcpt-radios", radios);

    // ':' at the end of row labels
    $nav_modal
      .find(
        ".wcpt-filter.wcpt-options-row > .wcpt-filter-heading > .wcpt-options-heading > .wcpt-item-row > .wcpt-text:last-child",
      )
      .each(function () {
        var $this = $(this),
          text = $this.text().trim();

        if (text.substr(-1) === ":") {
          $this.text(text.substr(0, text.length - 1));
        }
      });

    // switch option row to dropdown
    // Button layout stays a wrapping row of buttons, same as laptop.
    const switch_classes = {
      "wcpt-options-row": "wcpt-dropdown",
      "wcpt-option": "wcpt-dropdown-option",
      "wcpt-options-heading": "wcpt-dropdown-label",
      "wcpt-options": " wcpt-dropdown-menu",
    };
    $.each(switch_classes, function (key, value) {
      $nav_modal
        .find("." + key)
        .not(".wcpt-options-as-buttons, .wcpt-options-as-buttons ." + key)
        .removeClass(key)
        .addClass(value);
    });

    if (modal_type === "sort") {
      // Never combobox/split chrome in the sort modal
      nav_modal_strip_combobox($nav_modal);
    } else if (display_mode === "combobox") {
      nav_modal_force_combobox($nav_modal);
    } else {
      // dropdown + split_view: accordion / panel options, no combobox chrome
      nav_modal_strip_combobox($nav_modal);
    }

    wcpt_refresh_nav_filter_show_more($nav_modal);

    // Sidebar button rows are expanded on laptop. Start them closed in the
    // modal, same as the other accordion sections. A lone filter is reopened below.
    $nav_modal
      .find(".wcpt-filter.wcpt-options-as-buttons")
      .removeClass("wcpt-open wcpt-filter-open");

    if (modal_type !== "sort" && display_mode === "split_view") {
      nav_modal_build_split_view($nav_modal);
    }

    // append
    window.wcpt_nav_modal_scroll = window.scrollY;

    $("body")
      .trigger("wcpt-nav-modal-on")
      .addClass("wcpt-nav-modal-on")
      .append('<div class="wcpt-nav-modal-backdrop"></div>')
      .append($nav_modal);

    $(".wcpt-nav-modal-backdrop").one("click", function () {
      $nav_modal.trigger("wcpt_close");
    });

    // Sort modal: options list open by default (classic behavior)
    if (modal_type === "sort") {
      $nav_modal
        .find('.wcpt-nm-sort [data-wcpt-filter="sort_by"]')
        .addClass("wcpt-open wcpt-filter-open");
    }

    // open filter dropdown if its alone (stacked modes only)
    $other_filters = $nav_modal.find(
      '.wcpt-nm-filters .wcpt-filter:not([data-wcpt-filter="sort_by"])',
    );

    if (
      modal_type !== "sort" &&
      display_mode !== "split_view" &&
      $other_filters.length === 1
    ) {
      $other_filters.addClass("wcpt-filter-open wcpt-open");
    }

    if (modal_type !== "sort" && display_mode === "combobox") {
      nav_filter_feedback($nav_modal.find(".wcpt-navigation"));
    }

    if (modal_type !== "sort" && display_mode === "split_view") {
      nav_modal_refresh_split_dots($nav_modal);
    }

    // multirange
    $(".wcpt-range-slider-wrapper", $nav_modal).each(function () {
      var $this = $(this),
        $original = $this.children(".original"),
        $ghost = $this.children(".ghost"),
        $new_slider = $("<input/>").attr({
          type: "range",
          class: "wcpt-range-slider",
          min: $original.attr("min"),
          max: $original.attr("max"),
          step: $original.attr("step"),
          value: $original.attr("data-wcpt-initial-value"),
        });

      $original.add($ghost).remove();

      $this.append($new_slider);
      wcpt__multirange($new_slider[0]);
    });

    // apply
    //-- filter
    $nav_modal.find(".wcpt-nm-apply").on("click", function () {
      var $nav_clone = $nav_modal.clone();

      nav_clone_operations($nav_clone);

      var query = $("<form>").append($nav_clone).serialize(),
        $container = $("#" + wcpt_id);

      $nav_modal.trigger("wcpt_close");

      attempt_ajax($container, query, false, "filter");
    });
    //-- sort
    $nav_modal.filter(".wcpt-show-sort").on("change", function () {
      var $nav_clone = $nav_modal.clone();

      nav_clone_operations($nav_clone);

      var query = $("<form>").append($nav_clone).serialize(),
        $container = $("#" + wcpt_id);

      $nav_modal.trigger("wcpt_close");

      attempt_ajax($container, query, false, "filter");
    });

    // clear
    $nav_modal.find(".wcpt-nm-reset").on("click", function () {
      var query = $("<form>").append($nav_modal.clone()).serialize(),
        $container = $("#" + wcpt_id),
        query = "";

      $nav_modal.trigger("wcpt_close");

      attempt_ajax($container, query, false, "filter");
    });

    // close
    $nav_modal.find(".wcpt-nm-close").on("click", function (e) {
      e.preventDefault();

      var $container = $("#" + wcpt_id),
        radios = $.extend({}, $nav_modal.data("wcpt-radios"));

      $nav_modal.trigger("wcpt_close");

      $.each(radios, function (name, val) {
        $wcpt
          .find('input[type=radio][name="' + name + '"][value="' + val + '"]')
          .each(function () {
            $(this).prop("checked", "checked");
          });
      });
    });
  }

  $("body").on("wcpt_close", ".wcpt-nav-modal", function () {
    var $this = $(this),
      table_id = $this.attr("data-wcpt-table-id"),
      $container = $("#wcpt-" + table_id);

    $("body").trigger("wcpt-nav-modal-off").removeClass("wcpt-nav-modal-on");

    $(".wcpt-nav-modal-backdrop").remove();
    $this.remove();
    window.scroll(null, wcpt_nav_modal_scroll);
  });

  // row option change ev
  $("body").on("change", ".wcpt-options-row .wcpt-option input", function () {
    var $this = $(this),
      $label = $this.closest(".wcpt-option ");

    if ($this.is(":radio")) {
      if (this.checked) {
        $label.addClass("wcpt-active").siblings().removeClass("wcpt-active");
      }
    } else {
      // checkbox
      if (this.checked) {
        $label.addClass("wcpt-active");
      } else {
        $label.removeClass("wcpt-active");
      }
    }
  });

  // toggle
  $("body").on("click", ".wcpt-tg-trigger", function () {
    var $this = $(this),
      $toggle = $this.closest(".wcpt-toggle"),
      $table = $this.closest(".wcpt-table");

    $toggle.toggleClass(" wcpt-tg-on wcpt-tg-off ");
  });

  $("body").on("click", ".wcpt-rn-filter, .wcpt-rn-sort", nav_modal);

  // photoswipe

  // -- open
  function init_photoswipe($this, index, append_item) {
    // photoswipe gallery
    if (
      typeof PhotoSwipe !== "undefined" &&
      typeof PhotoSwipeUI_Default !== "undefined"
    ) {
      var items = JSON.parse($this.attr("data-wcpt-photoswipe-items")),
        index = typeof index == "undefined" || !index ? 0 : parseInt(index),
        color_theme = $this.attr("data-wcpt-lightbox-color-theme") || "black";

      // append items
      if (append_item) {
        items.push(append_item);
      }

      var index_src = items[index].src;

      // remove duplicates
      var unique_src = [],
        _items = [];

      $.each(items, function (index2, item) {
        if (-1 === $.inArray(item.src, unique_src)) {
          _items.push(item);
          unique_src.push(item.src);
        }
      });
      items = _items;

      var options = JSON.parse($this.attr("data-wcpt-photoswipe-options")),
        photoswipe = new PhotoSwipe(
          $(".pswp")[0],
          PhotoSwipeUI_Default,
          items,
          options,
        );

      photoswipe.init();

      // add wcpt-photoswipe class and trigger selector attr
      var color_theme_class = "wcpt-photoswipe--theme-" + color_theme;
      $(".pswp").addClass("wcpt-photoswipe " + color_theme_class);

      // add wcpt class on photoswipe and trigger selector

      // reposition index in case item was deleted
      $.each(items, function (index3, item) {
        if (item.src === index_src) {
          index = index3;
        }
      });

      photoswipe.goTo(index);

      var $body = $("body");

      $body.addClass("wcpt-photoswipe-visible");
      photoswipe.listen("close", function () {
        setTimeout(function () {
          // fix photoswipe click through bug
          $body.removeClass("wcpt-photoswipe-visible");
        }, 10);
      });

      // remove wcpt-photoswipe class and trigger selector attr after closing
      photoswipe.listen("destroy", function () {
        $(".pswp").removeClass("wcpt-photoswipe " + color_theme_class);
      });

      $(photoswipe.container).data("wcpt_photoswipe", photoswipe);

      return true;
    } else {
      return false;
    }
  }

  // -- close
  $("body").on("click", ".pswp__container", function (e) {
    var $this = $(this),
      photoswipe = $this.data("wcpt_photoswipe");

    if (window.innerWidth < 720 && photoswipe) {
      var $target = $(e.target);
      if (!$target.closest(".pswp__button").length) {
        photoswipe.close();
      }
    }
  });

  // gallery strip

  // -- image
  $("body").on("click", ".wcpt-gallery__item", function () {
    var $this = $(this),
      index = parseInt($this.attr("data-wcpt-gallery-item")),
      $gallery = $this.closest(".wcpt-gallery");

    if (!$gallery.hasClass("wcpt-gallery--include-featured")) {
      index += 1;
    }

    init_photoswipe($gallery, index);
  });

  // -- link
  $("body").on("click", ".wcpt-gallery a", function (e) {
    e.preventDefault();

    var $this = $(this),
      $gallery = $this.closest(".wcpt-gallery");

    init_photoswipe($gallery);
  });

  // image lightbox
  $("body").on("click", ".wcpt-lightbox-enabled", function () {
    destroy_offset_zoom_containers();

    var $this = $(this);
    if (
      $this
        .closest(".wcpt")
        .hasClass("wcpt-quick-view-trigger--product-image") &&
      !$this
        .closest(".wcpt-row")
        .hasClass("wcpt-quick-view-trigger__disabled-for-product")
    ) {
      return;
    }

    var index = 0,
      $row = get_product_rows($this),
      src = $this.attr("data-wcpt-lightbox"),
      pswp_items = JSON.parse($this.attr("data-wcpt-photoswipe-items")),
      append_item = false;

    if (
      $row.attr("data-wcpt-type") === "variable" &&
      $row.data("wcpt_variation_selected")
    ) {
      var variation = $row.data("wcpt_variation"),
        src = variation.image.full_src,
        found = false;

      $.each(pswp_items, function (_index, item) {
        if (item.src == src) {
          index = _index;
          found = true;
          return false;
        }
      });

      if (!found) {
        append_item = {
          src: variation.image.full_src,
          w: variation.image.full_src_w,
          h: variation.image.full_src_h,
          title: variation.image.title,
        };

        index = pswp_items.length;
      }
    } else {
      // get starting index
      if ($this.attr("data-wcpt-photoswipe-items")) {
        $.each(pswp_items, function (_index, item) {
          if (item.src == src) {
            index = _index;
            return false;
          }
        });
      }
    }

    if (!init_photoswipe($this, index, append_item)) {
      var $el = $(
        '<div class="wcpt-lightbox-screen"><div class="wcpt-lightbox-loader"></div><div class="wcpt-lightbox-close"></div><img class="wcpt-lightbox-image" src="' +
          src +
          '"></div>',
      );
      $("body").append($el);
      $el.on("click ", function () {
        $el.remove();
      });
    }
  });

  // image zoom
  //-- image hover
  $("body").on(
    "mouseenter",
    '.wcpt-zoom-enabled[data-wcpt-zoom-trigger="image_hover"]',
    function () {
      var $this = $(this),
        level = $this.attr("data-wcpt-zoom-level");
      if (!level) {
        level = "1.5";
      }

      if ($this.closest(".wcpt-device-tablet, .wcpt-device-phone").length) {
        return;
      }

      $this.css({
        transform: "scale(" + level + ")",
        "z-index": "2",
      });

      $this.one("mouseleave", function () {
        $this.css({
          transform: "",
          "z-index": "",
        });
      });
    },
  );
  //-- row hover
  $("body").on("mouseenter", ".wcpt-row", function () {
    var $row = $(this);
    $row
      .find('.wcpt-zoom-enabled[data-wcpt-zoom-trigger="row_hover"]')
      .each(function () {
        var $zoom_me = $(this),
          level = $zoom_me.attr("data-wcpt-zoom-level");
        if (!level) {
          level = "1.5";
        }

        if (
          $zoom_me.closest(".wcpt-device-tablet, .wcpt-device-phone").length
        ) {
          return;
        }

        $zoom_me.css({
          transform: "scale(" + level + ")",
          "z-index": "2",
        });

        $row.one("mouseleave", function () {
          $zoom_me.css({
            transform: "",
            "z-index": "",
          });
        });
      });
  });

  // product image offset zoom
  // -- attach hover handler
  $("body").on(
    "mouseenter.wcpt_offset_zoom",
    ".wcpt-product-image-wrapper--offset-zoom-enabled, .wcpt-gallery--offset-zoom-enabled .wcpt-gallery__item-wrapper",
    function (e) {
      var $this = $(this),
        $img = $this.find("img").not(".wcpt-product-image-on-hover").first(),
        zoom_src = $this.attr("data-wcpt-offset-zoom-image-src"),
        $offset_zoom_img = $("<img>", {
          class: "wcpt-offset-zoom-container__image",
          src: zoom_src || $img.attr("src"),
        });

      var $offset_zoom = $("<div>", {
          class:
            "wcpt-offset-zoom-container " +
            $this.attr("data-wcpt-offset-zoom-image-html-class"),
        }).append($offset_zoom_img),
        $wcpt = $this.closest(".wcpt"),
        original_title = $img.attr("title");

      // Remove the title on mouseenter and store original in data attr
      $img.data("wcpt-original-title", original_title);
      $img.removeAttr("title");

      if ($this.closest(".frzTbl--grab-and-scroll--grabbing").length) {
        return;
      }

      destroy_offset_zoom_containers();

      $wcpt.append($offset_zoom).on("mousemove.wcpt_offset_zoom", function (e) {
        position_offset_zoom_container(e, $offset_zoom, $this);
      });

      setTimeout(function () {
        $offset_zoom.addClass("wcpt-offset-zoom-container--fade-in");
      }, 50);

      $this.on("mouseleave", function () {
        // Restore the original title on mouseleave
        var $img = $this.find("img"),
          original_title = $img.data("wcpt-original-title");
        if (typeof original_title !== "undefined") {
          $img.attr("title", original_title);
        }
        destroy_offset_zoom_containers();
      });
    },
  );
  // -- turn off hover handler on touch screens
  $("body").on("touchstart", function () {
    $("body").off("mouseenter.wcpt_offset_zoom");
  });

  function position_offset_zoom_container(e, $offset_zoom, $trigger) {
    var left = e.originalEvent.clientX + 40,
      top = e.originalEvent.clientY,
      position = "right";

    $offset_zoom.css({
      left: left,
      top: top,
    });

    var rect = $offset_zoom.get(0).getBoundingClientRect(),
      viewport_width =
        window.innerWidth || document.documentElement.clientWidth,
      viewport_height =
        window.innerHeight || document.documentElement.clientHeight;

    if (rect.right > viewport_width) {
      position = "left";
    }

    if (position == "left") {
      left = $trigger.get(0).getBoundingClientRect().left - 40 - rect.width;
    }

    if (rect.top < 0) {
      top = 0 + 0.25 * rect.height;
    } else if (rect.bottom > viewport_height) {
      top -= rect.bottom - viewport_height;
    }

    $offset_zoom.css({
      left: left,
      top: top,
    });
  }

  function destroy_offset_zoom_containers() {
    $(".wcpt-offset-zoom-container").remove();
    $body.off("mousemove.wcpt_offset_zoom");
  }

  // uncheck variation radio
  $("body").on("click", ".wcpt-variation-radio", function (e) {
    var $this = $(this),
      $variation = $this.closest(".wcpt-select-variation"),
      $row = $this.closest(".wcpt-row");

    if (
      $variation.hasClass("wcpt-selected") &&
      window.navigator.userAgent.indexOf("Edge") == -1
    ) {
      $this.prop("checked", false);
      $this.change();

      $row.trigger("select_variation", {
        variation_id: false,
        complete_match: false,
        attributes: false,
        variation: false,
        variation_found: false,
        variation_selected: false,
        variation_available: false,
      });
    }
  });

  // variation selected class toggle
  $("body").on("change", ".wcpt-variation-radio", function () {
    var $this = $(this),
      $others = $this
        .closest(".wcpt")
        .find('.wcpt-variation-radio[name="' + $this.attr("name") + '"]')
        .not($this),
      $variation = $this.closest(".wcpt-select-variation");

    if ($this.is(":checked")) {
      $variation.addClass("wcpt-selected");
    } else {
      $variation.removeClass("wcpt-selected");
    }

    $others
      .not(":checked")
      .closest(".wcpt-select-variation")
      .removeClass("wcpt-selected");
  });

  // select variation (main)
  //-- sync
  $("body").on(
    "select_variation",
    ".wcpt-product-type-variable",
    function (e, data) {
      if (!wcpt_is_real_container($(this).closest(".wcpt"))) {
        return;
      }

      var $row = get_product_rows($(this));

      // update dropdown
      var $variation_dropdown = $row.find(".wcpt-select-variation-dropdown");
      $variation_dropdown.val(data.variation_id ? data.variation_id : "");

      // update radio
      $row
        .find('.wcpt-variation-radio[value="' + data.variation_id + '"]')
        .prop("checked", true);

      // update form
      $row.find(".variations_form").each(function () {
        var $this = $(this);
        current_variation_id =
          $(".variation_id", $this).val() === "0"
            ? ""
            : $(".variation_id", $this).val();

        if (data.variation_id != current_variation_id) {
          window.wcpt_form_reset_flag = true;
          $(".reset_variations", $this).trigger("click.wc-variation-form");
          window.wcpt_form_reset_flag = false;

          // select variation in form
          if (data.variation_id) {
            $(".variations select", $this).each(function () {
              var $this = $(this),
                name = $this.attr("name");

              if (typeof data.attributes[name] !== "undefined") {
                $this.val(data.attributes[name]);
              } else {
                $this.val("");
              }
            });

            $this.trigger("check_variations");
          }
        }
      });

      // update row
      $row.data("wcpt_variation", data.variation);
      $row.data("wcpt_variation_id", data.variation_id);
      $row.data("wcpt_complete_match", data.complete_match);
      $row.data("wcpt_attributes", data.attributes);
      $row.data("wcpt_variation_found", data.variation_found);
      $row.data("wcpt_variation_selected", data.variation_selected);
      $row.data("wcpt_variation_available", data.variation_available);
      $row.data("wcpt_variation_qty", data.variation_qty);

      // update total
      update_row_total($row);
      update_table_add_selected_to_cart.call($row.get(0));

      // reset
      if (!data.variation_selected) {
        // -- add to cart buton
        var $button = $row.find('[data-wcpt-link-code^="cart"]');

        // -- -- no variation selected
        if (
          $row.find(".wcpt-add-to-cart-wrapper").length || // cart form
          $variation_dropdown.length || // select variation -- dropdown
          $row.find(".wcpt-variation-radio").length // select variation -- radio
        ) {
          disable_button($button, "wcpt-no-variation-selected");
        }

        // -- -- out of stock
        if ($row.hasClass("wcpt-all-variations-out-of-stock")) {
          disable_button($button, "wcpt-all-variations-out-of-stock");
        } else {
          enable_button($button, "wcpt-all-variations-out-of-stock");
        }

        // -- checkbox (UI only — do not clear cross-page persisted checkbox state)
        $row.first().trigger("wcpt_checkbox_change", false);

        // -- qty input
        var $qty_wrapper = $row.find(".wcpt-quantity"),
          $qty = $qty_wrapper.find("input[type=number].qty");

        // -- -- disabled
        $qty_wrapper.addClass("wcpt-disabled");
        $qty.attr("disabled", "disabled");

        if ($qty.length) {
          $qty.each(function () {
            var $this = $(this),
              inital_value = $this.attr("data-wcpt-initial-value"),
              value = "";

            if (inital_value === "0") {
              value = 0;
            } else if (inital_value == "min") {
              // No variation selected → max is 0
              value = 0;
            } else {
              value = "";
            }

            $this.attr({
              min: "0",
              max: "0",
              step: "",
              value: value,
            });

            $this.val(value);

            limit_qty_controller($this.closest(".wcpt-quantity"));
          });
        }

        // -- product image
        var $product_image_wrapper = $(".wcpt-product-image-wrapper", $row),
          $product_image = $(
            ".wcpt-product-image-wrapper > img:not(.wcpt-product-image-on-hover)",
            $row,
          ),
          $original_row = wcpt_get_original_row($row);

        if ($product_image_wrapper.length) {
          if (!$original_row.data("wcpt_default_image")) {
            if ($product_image[0]) {
              // lazy load fix
              $original_row.data(
                "wcpt_default_image",
                $product_image[0].outerHTML,
              );
            } else {
              handle_product_image_lazy_load($product_image_wrapper);
            }
          } else {
            $product_image.replaceWith(
              $original_row.data("wcpt_default_image"),
            );
          }

          if ($product_image_wrapper.hasClass("wcpt-lightbox-enabled")) {
            if (!$product_image_wrapper.attr("data-wcpt-lightbox--original")) {
              $product_image_wrapper.attr(
                "data-wcpt-lightbox--original",
                $product_image_wrapper.attr("data-wcpt-lightbox"),
              );
            } else {
              $product_image_wrapper.attr(
                "data-wcpt-lightbox",
                $product_image_wrapper.attr("data-wcpt-lightbox--original"),
              );
            }
          }

          if (
            $product_image_wrapper.hasClass(
              "wcpt-product-image-wrapper--offset-zoom-enabled",
            )
          ) {
            if (
              !$product_image_wrapper.attr(
                "data-wcpt-offset-zoom-image-src--original",
              )
            ) {
              $product_image_wrapper.attr(
                "data-wcpt-offset-zoom-image-src--original",
                $product_image_wrapper.attr("data-wcpt-offset-zoom-image-src"),
              );
            } else {
              $product_image_wrapper.attr(
                "data-wcpt-offset-zoom-image-src",
                $product_image_wrapper.attr(
                  "data-wcpt-offset-zoom-image-src--original",
                ),
              );
            }
          }
        }

        // -- sku
        $row.find(".wcpt-sku").each(function () {
          var $sku = $(this),
            sku = $sku.attr("data-wcpt-sku");
          var $label = $sku.find(".wcpt-property-label");
          if ($label.length) {
            $sku.html($label.prop("outerHTML") + sku);
          } else {
            $sku.text(sku);
          }
        });

        // -- gtin
        $row.find(".wcpt-gtin").each(function () {
          var $gtin = $(this),
            gtin = $gtin.attr("data-wcpt-gtin");
          $gtin.text(gtin); // revert to variable product gtin
        });

        // -- product id
        $row.find(".wcpt-product-id").each(function () {
          var $product_id = $(this),
            product_id = $product_id.attr("data-wcpt-product-id");
          $product_id.text(product_id); // revert to variable product ID
        });

        // -- price

        // -- -- wcpt price element
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-price.wcpt-variable-switch")
          .each(function () {
            var $this = $(this),
              id = $this.attr("data-wcpt-element-id"),
              tpl = $this.attr("data-wcpt-variable-template"),
              template_html = table_template_html(
                $this,
                id,
                "data-wcpt-price-type",
                tpl,
              ),
              $html,
              o = [
                "highest-price",
                "lowest-price",
                "sale-price",
                "regular-price",
              ];

            // No template yet (paginate / infinite scroll before merge) — keep
            // the server-rendered default price instead of wiping it blank.
            if (!template_html) {
              return;
            }

            $html = $(template_html);

            $.each(o, function (index, val) {
              $(".wcpt-" + val + " .wcpt-amount", $html).text(
                $this.attr("data-wcpt-" + val),
              );
            });

            $this.html($html);

            if (tpl == "sale") {
              $this.addClass("wcpt-product-on-sale");
            } else {
              $this.removeClass("wcpt-product-on-sale");
            }
          });

        // -- -- default woocommerce template
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-variable-price-default-woocommerce-template")
          .each(function () {
            var $this = $(this);
            $default = $(".wcpt-variable-switch__default", $this);
            $default.show().next(".price").remove();
          });

        // -- -- price attribute
        $row.attr("data-wcpt-price", "");

        // -- on sale
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-on-sale.wcpt-variable-switch")
          .each(function () {
            var $this = $(this);
            $this.addClass("wcpt-hide");
          });

        // -- availability
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-availability.wcpt-variable-switch")
          .each(function () {
            var $this = $(this),
              id = $this.attr("data-wcpt-element-id"),
              stock = $this.attr("data-wcpt-stock"),
              message_tpl = $this.attr("data-wcpt-default-message_tpl"),
              stock_class = $this.attr("data-wcpt-default-stock_class"),
              message = table_template_html(
                $this,
                id,
                "data-wcpt-availability-message",
                message_tpl,
              ),
              $label = $this.find(".wcpt-property-label"),
              label_html = $label.length ? $label.prop("outerHTML") : "",
              $message = $($.parseHTML("<span>" + message + "</span>"));

            $this.html(
              label_html +
                "<span class='" +
                stock_class +
                "'>" +
                $message
                  .find(".wcpt-stock-placeholder")
                  .text(stock)
                  .end()
                  .html() +
                "</span>",
            );
          });

        // -- stock
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-stock")
          .each(function () {
            var $this = $(this),
              stock = $this.attr("data-wcpt-stock"),
              rules = $this.attr("data-wcpt-stock-range-labels"),
              parsed_rules = !rules || rules == "{}" ? [] : JSON.parse(rules),
              $label = $this.find(".wcpt-property-label"),
              label_html = $label.length ? $label.prop("outerHTML") : "",
              label = stock;

            var found_rule = false;

            if (stock && parsed_rules.length) {
              $.each(parsed_rules, function (index, rule) {
                if (rule[0] <= stock && rule[1] >= stock) {
                  label = rule[2];
                  found_rule = true;
                }
              });
            }

            if (!found_rule && stock < 0) {
              stock = "";
              label = "";
            }

            $this.html(label_html + (label + "").replace("[stock]", stock));
          });

        // -- dimensions
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-dimensions")
          .each(function () {
            var $this = $(this);
            $this.html($this.attr("data-wcpt-default-dimensions"));
          });

        // -- height
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-height")
          .each(function () {
            var $this = $(this),
              template = $this.attr("data-wcpt-template"),
              empty_template = $this.attr("data-wcpt-empty-template"),
              height = $this.attr("data-wcpt-default-height");

            if (!height) {
              $this.html(empty_template ? empty_template : "");
            } else {
              $this.html(
                template ? template.replace("{n}", height) : empty_template,
              );
            }
          });

        // -- width
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-width")
          .each(function () {
            var $this = $(this),
              template = $this.attr("data-wcpt-template"),
              empty_template = $this.attr("data-wcpt-empty-template"),
              width = $this.attr("data-wcpt-default-width");

            if (!width) {
              $this.html(empty_template ? empty_template : "");
            } else {
              $this.html(template ? template.replace("{n}", width) : width);
            }
          });

        // -- length
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-length")
          .each(function () {
            var $this = $(this),
              template = $this.attr("data-wcpt-template"),
              empty_template = $this.attr("data-wcpt-empty-template"),
              length = $this.attr("data-wcpt-default-length");

            if (!length) {
              $this.html(empty_template ? empty_template : "");
            } else {
              $this.html(template ? template.replace("{n}", length) : length);
            }
          });

        // -- weight
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-weight")
          .each(function () {
            var $this = $(this),
              template = $this.attr("data-wcpt-template"),
              empty_template = $this.attr("data-wcpt-empty-template"),
              weight = $this.attr("data-wcpt-default-weight");

            if (!weight) {
              $this.html(empty_template ? empty_template : "");
            } else {
              $this.html(template ? template.replace("{n}", weight) : weight);
            }
          });

        // -- custom field
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-custom-field.wcpt-variable-switch")
          .each(function () {
            var $this = $(this),
              element_id = $this.attr("data-wcpt-element-id"),
              product_id = $this
                .closest(".wcpt-row")
                .attr("data-wcpt-product-id"),
              table_id = $this.closest(".wcpt").attr("data-wcpt-table-id"),
              $label = $this.find(".wcpt-property-label"),
              label_html = $label.length ? $label.prop("outerHTML") : "";

            if (
              "undefined" !==
              typeof window["wcpt_" + table_id + "_variable_switch_cf"]
            ) {
              var cf_vals = window["wcpt_" + table_id + "_variable_switch_cf"];
              if ("undefined" !== typeof cf_vals[element_id]) {
                $this.html(label_html + cf_vals[element_id][product_id]);
              }
            }
          });
      }

      if (!$.isEmptyObject(data.variation)) {
        // -- add to cart buton
        var $button = $row.find('[data-wcpt-link-code^="cart"]');

        // -- -- no variation selected
        enable_button($button, "wcpt-no-variation-selected");

        // -- -- out of stock
        if (data.variation.is_in_stock) {
          enable_button($button, "wcpt-variation-out-of-stock");
        } else {
          disable_button($button, "wcpt-variation-out-of-stock");
        }

        // -- qty input
        var $qty_wrapper = $row.find(".wcpt-quantity"),
          $qty = $qty_wrapper.find("input[type=number].qty");

        // -- -- disabled
        if (data.variation.is_in_stock) {
          $qty_wrapper.removeClass("wcpt-disabled");
          $qty.removeAttr("disabled");
        } else {
          $qty_wrapper.addClass("wcpt-disabled");
          $qty.attr("disabled", "disabled");
        }

        if ($qty.length) {
          $qty.each(function () {
            var $this = $(this),
              $qty_wrapper = $this.closest(".wcpt-quantity"),
              inital_value = $this.attr("data-wcpt-initial-value"),
              min = data.variation.min_qty
                ? parseFloat(data.variation.min_qty)
                : 1,
              max = data.variation.max_qty
                ? parseFloat(data.variation.max_qty)
                : "",
              step = data.variation.step ? parseFloat(data.variation.step) : "",
              value = "";

            // validate val
            var current_val = parseFloat($this.val());
            if (current_val && current_val !== NaN) {
              // neither empty, nor 0
              if (current_val < min) {
                value = min;
              } else if (max && current_val > max) {
                value = max;
              } else {
                value = current_val;
              }
            }

            if (
              inital_value === "min" &&
              $this.attr("data-wcpt-reset-on-variation-change")
            ) {
              value = min;
            }

            var wcpt_min = min;

            if (inital_value === "0") {
              min = "0";
            }

            $this.attr({
              value: value,
              min: min,
              "data-wcpt-min": wcpt_min,
              max: max,
              step: step,
            });

            $this.val(value);

            $.each(["min", "max", "step"], function (index, attr) {
              $qty_wrapper
                .find(".wcpt-quantity-error-placeholder--" + attr)
                .text($this.attr(attr));
            });

            $this.trigger("change");
          });
        }

        // -- qty select
        var $select = $row.find(".wcpt-quantity > select.wcpt-qty-select");
        if ($select.length) {
          // re-create select
          var qty_label = $select.attr("data-wcpt-qty-label"),
            max_qty = parseInt($select.attr("data-wcpt-max-qty")),
            val = data.variation.min_qty,
            options =
              '<option value="' +
              data.variation.min_qty +
              '" selected="selected">' +
              qty_label +
              data.variation.min_qty +
              "</option>";
          if (data.variation.max_qty) {
            max_qty = data.variation.max_qty;
          }

          while (val < max_qty) {
            val += data.variation.step || 1;
            options += "<option>" + val + "</option>";
          }
          $select.html(options);
          $select.attr("min", data.variation.min_qty);
        }

        // -- product image
        var $product_image_wrapper = $(".wcpt-product-image-wrapper", $row),
          $product_image = $(
            ".wcpt-product-image-wrapper img:not(.wcpt-product-image-on-hover)",
            $row,
          ),
          $original_row = wcpt_get_original_row($row);

        if ($product_image[0]) {
          if (!$original_row.data("wcpt_default_image")) {
            $original_row.data(
              "wcpt_default_image",
              $product_image[0].outerHTML,
            );
          }

          // replace variation image accoring to 'product image' element size settings
          if (data.variation.wcpt_image && data.variation.wcpt_image.src) {
            data.variation.image.src = data.variation.image.srcset =
              data.variation.wcpt_image.src;
          }

          if (
            $product_image.length &&
            data.variation.image &&
            data.variation.image.src
          ) {
            $product_image.attr({
              src: data.variation.image.src,
              srcset: data.variation.image.srcset
                ? data.variation.image.srcset
                : "",
              sizes: data.variation.image.sizes,
            });

            if ($product_image_wrapper.hasClass("wcpt-lightbox-enabled")) {
              if (
                !$product_image_wrapper.attr("data-wcpt-lightbox--original")
              ) {
                $product_image_wrapper.attr(
                  "data-wcpt-lightbox--original",
                  $product_image_wrapper.attr("data-wcpt-lightbox"),
                );
              }

              $product_image_wrapper.attr(
                "data-wcpt-lightbox",
                data.variation.image.full_src,
              );
            }

            if (
              $product_image_wrapper.hasClass(
                "wcpt-product-image-wrapper--offset-zoom-enabled",
              )
            ) {
              if (
                !$product_image_wrapper.attr(
                  "data-wcpt-offset-zoom-image-src--original",
                )
              ) {
                $product_image_wrapper.attr(
                  "data-wcpt-offset-zoom-image-src--original",
                  $product_image_wrapper.attr(
                    "data-wcpt-offset-zoom-image-src",
                  ),
                );
              }

              $product_image_wrapper.attr(
                "data-wcpt-offset-zoom-image-src",
                data.variation.image.full_src,
              );
            }
          }
        } else {
          handle_product_image_lazy_load($product_image_wrapper);
        }

        // -- sku
        if (data.variation.sku) {
          $row.find(".wcpt-sku").each(function () {
            var $this = $(this);
            if ($this.hasClass("wcpt-variable-switch")) {
              var $label = $this.find(".wcpt-property-label");
              if ($label.length) {
                $this.html($label.prop("outerHTML") + data.variation.sku);
              } else {
                $this.text(data.variation.sku);
              }
            }
          });
        }

        // -- gtin
        if (data.variation.wcpt_gtin) {
          $row.find(".wcpt-gtin").each(function () {
            var $this = $(this);
            if ($this.hasClass("wcpt-variable-switch")) {
              $this.text(data.variation.wcpt_gtin);
            }
          });
        }

        // -- product id
        if (data.variation.variation_id) {
          $row.find(".wcpt-product-id").each(function () {
            var $this = $(this);
            if ($this.hasClass("wcpt-variable-switch")) {
              $this.text(data.variation.variation_id);
            }
          });
        }

        // -- price

        // -- -- wcpt price element
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-price.wcpt-variable-switch")
          .each(function () {
            var $this = $(this),
              id = $this.attr("data-wcpt-element-id"),
              tpl =
                parseFloat(data.variation.display_price) <
                parseFloat(data.variation.display_regular_price)
                  ? "sale"
                  : "regular",
              template_html = table_template_html(
                $this,
                id,
                "data-wcpt-price-type",
                tpl,
              ),
              $html;

            if (!template_html) {
              return;
            }

            $html = $(template_html);

            $html
              .find(".wcpt-regular-price .wcpt-amount")
              .text(data.variation.display_regular_price)
              .end()
              .find(".wcpt-sale-price .wcpt-amount")
              .text(data.variation.display_price);
            $this.html($html);

            if (tpl == "sale") {
              $this.addClass("wcpt-product-on-sale");
            } else {
              $this.removeClass("wcpt-product-on-sale");
            }
          });

        // -- -- default woocommerce template
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-variable-price-default-woocommerce-template")
          .each(function () {
            var $this = $(this);
            $default = $(".wcpt-variable-switch__default", $this);

            if (!data.variation.price_html) {
              // single variation won't have price html
              return;
            }

            $default
              .hide()
              .nextAll(".price")
              .remove()
              .end()
              .after(data.variation.price_html);
          });

        // -- -- price attribute
        $row.attr("data-wcpt-price", data.variation.display_price);

        // -- on sale
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-on-sale.wcpt-variable-switch")
          .each(function () {
            var $this = $(this),
              precision = $this.attr("data-wcpt-precision"),
              is_on_sale =
                parseFloat(data.variation.display_price) <
                parseFloat(data.variation.display_regular_price),
              $price_diff = $this.find(".wcpt-on-sale__price-diff"),
              $percent_diff = $this.find(".wcpt-on-sale__percent-diff");

            if (is_on_sale) {
              $this.removeClass("wcpt-hide");

              var price_diff =
                data.variation.display_regular_price -
                data.variation.display_price;
              var percent_diff = parseFloat(
                (
                  (price_diff / data.variation.display_regular_price) *
                  100
                ).toFixed(precision),
              );

              $price_diff.html(format_price(price_diff));
              $percent_diff.text(percent_diff);
            } else {
              $this.addClass("wcpt-hide");
            }
          });

        // -- availability
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-availability.wcpt-variable-switch")
          .each(function () {
            var $this = $(this),
              id = $this.attr("data-wcpt-element-id"),
              message_tpl = "",
              stock_class = "",
              out_of_stock_message = table_template_html(
                $this,
                id,
                "data-wcpt-availability-message",
                "out_of_stock_message",
              ),
              low_stock_message = table_template_html(
                $this,
                id,
                "data-wcpt-availability-message",
                "low_stock_message",
              ),
              single_stock_message = table_template_html(
                $this,
                id,
                "data-wcpt-availability-message",
                "single_stock_message",
              ),
              in_stock_message = table_template_html(
                $this,
                id,
                "data-wcpt-availability-message",
                "in_stock_message",
              ),
              in_stock_managed_message = table_template_html(
                $this,
                id,
                "data-wcpt-availability-message",
                "in_stock_managed_message",
              ),
              on_backorder_message = table_template_html(
                $this,
                id,
                "data-wcpt-availability-message",
                "on_backorder_message",
              ),
              on_backorder_managed_message = table_template_html(
                $this,
                id,
                "data-wcpt-availability-message",
                "on_backorder_managed_message",
              ),
              low_stock_threshold = $this.attr("data-wcpt-low_stock_threshold");

            $this.show();

            if (!data.variation.is_in_stock) {
              message_tpl = "out_of_stock_message";
              stock_class = "wcpt-out-of-stock";
            } else if (
              ((data.variation.managing_stock &&
                data.variation.is_on_backorder &&
                data.variation.backorders_require_notification) ||
                (!data.variation.managing_stock &&
                  data.variation.is_on_backorder)) &&
              on_backorder_message
            ) {
              message_tpl = "on_backorder_message";
              stock_class = "wcpt-on-backorder";
            } else if (data.variation.managing_stock) {
              // in stock, managed
              message_tpl = "in_stock_managed_message";
              stock_class = "wcpt-in-stock";

              if (!data.variation.backorders_allowed) {
                if (
                  // low stock
                  data.variation.stock == 1 &&
                  single_stock_message
                ) {
                  message_tpl = "single_stock_message";
                  stock_class = "wcpt-low-stock";
                } else if (
                  // single stock
                  low_stock_message &&
                  low_stock_threshold &&
                  data.variation.stock <= low_stock_threshold
                ) {
                  message_tpl = "low_stock_message";
                  stock_class = "wcpt-low-stock";
                }
              } else if (
                data.variation.backorders_require_notification &&
                on_backorder_managed_message
              ) {
                // backorder allowed, managed stock, greater than 0
                message_tpl = "on_backorder_managed_message";
                stock_class = "wcpt-on-backorder";
              } else if (data.variation.stock <= 0) {
                // backorder allowed, managed stock, 0 or less
                message_tpl = "on_backorder_message";
                stock_class = "";
                $this.hide();
              } else {
                // backorder allowed, managed stock, greater than 0
                message_tpl = "in_stock_message";
                stock_class = "wcpt-in-stock";
              }
            } else {
              // in stock, not managed
              message_tpl = "";
              stock_class = "";

              if (in_stock_message) {
                message_tpl = "in_stock_message";
                stock_class = "wcpt-in-stock";
              }
            }

            const $message = $(
              $.parseHTML(
                "<span>" +
                  table_template_html(
                    $this,
                    id,
                    "data-wcpt-availability-message",
                    message_tpl,
                  ) +
                  "</span>",
              ),
            );
            const $label = $this.find(".wcpt-property-label");
            const label_html = $label.length ? $label.prop("outerHTML") : "";

            $this.html(
              label_html +
                "<span class='" +
                stock_class +
                "'>" +
                $message
                  .find(".wcpt-stock-placeholder")
                  .text(data.variation.stock ? data.variation.stock : "")
                  .end()
                  .html() +
                "</span>",
            );
          });

        // -- stock
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-stock.wcpt-variable-switch")
          .each(function () {
            var $this = $(this),
              stock = data.variation.stock,
              rules = $this.attr("data-wcpt-stock-range-labels"),
              parsed_rules = !rules || rules == "{}" ? [] : JSON.parse(rules),
              $label = $this.find(".wcpt-property-label"),
              label_html = $label.length ? $label.prop("outerHTML") : "",
              label = stock;

            if (
              typeof label === "undefined" ||
              label === null ||
              label == NaN
            ) {
              $this.hide();
              return;
            } else {
              $this.show();
            }

            var found_rule = false;
            if (stock && parsed_rules.length) {
              $.each(parsed_rules, function (index, rule) {
                if (rule[0] <= stock && rule[1] >= stock) {
                  label = rule[2];
                  found_rule = true;
                }
              });
            }

            if (!found_rule && stock < 0) {
              stock = "";
              label = "";
            }

            $this.html(label_html + (label + "").replace("[stock]", stock));
          });

        // -- dimensions
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-dimensions.wcpt-variable-switch")
          .each(function () {
            var $this = $(this);
            $this.html(data.variation.dimensions_html);
          });

        // -- height
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-height.wcpt-variable-switch")
          .each(function () {
            var $this = $(this),
              template = $this.attr("data-wcpt-template"),
              empty_template = $this.attr("data-wcpt-empty-template"),
              height = data.variation.dimensions.height;

            if (!height) {
              $this.html(empty_template ? empty_template : "");
            } else {
              $this.html(
                template ? template.replace("{n}", height) : empty_template,
              );
            }
          });

        // -- width
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-width.wcpt-variable-switch")
          .each(function () {
            var $this = $(this),
              template = $this.attr("data-wcpt-template"),
              empty_template = $this.attr("data-wcpt-empty-template"),
              width = data.variation.dimensions.width;

            if (!width) {
              $this.html(empty_template ? empty_template : "");
            } else {
              $this.html(template ? template.replace("{n}", width) : width);
            }
          });

        // -- length
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-length.wcpt-variable-switch")
          .each(function () {
            var $this = $(this),
              template = $this.attr("data-wcpt-template"),
              empty_template = $this.attr("data-wcpt-empty-template"),
              length = data.variation.dimensions.length;

            if (!length) {
              $this.html(empty_template ? empty_template : "");
            } else {
              $this.html(template ? template.replace("{n}", length) : length);
            }
          });

        // -- weight
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-weight.wcpt-variable-switch")
          .each(function () {
            var $this = $(this),
              template = $this.attr("data-wcpt-template"),
              empty_template = $this.attr("data-wcpt-empty-template"),
              weight = data.variation.weight;

            if (!weight) {
              $this.html(empty_template ? empty_template : "");
            } else {
              $this.html(template ? template.replace("{n}", weight) : weight);
            }
          });

        // -- custom field
        $row
          .filter(".wcpt-product-type-variable")
          .find(".wcpt-custom-field.wcpt-variable-switch")
          .each(function () {
            var $this = $(this),
              element_id = $this.attr("data-wcpt-element-id"),
              table_id = $this.closest(".wcpt").attr("data-wcpt-table-id");
            (($label = $this.find(".wcpt-property-label")),
              (label_html = $label.length ? $label.prop("outerHTML") : ""));

            if (
              "undefined" !==
              typeof window["wcpt_" + table_id + "_variable_switch_cf"]
            ) {
              var cf_vals = window["wcpt_" + table_id + "_variable_switch_cf"];
              if ("undefined" !== typeof cf_vals[element_id]) {
                $this.html(
                  label_html + cf_vals[element_id][data.variation.variation_id],
                );
              }
            }
          });
      }
    },
  );

  //-- -- update from dropdown
  $("body").on("change", ".wcpt-select-variation-dropdown", function (e) {
    var $this = $(this),
      $selected = $this.find("option:selected"),
      $row = $this.closest(".wcpt-row");

    if (!wcpt_is_real_container($this.closest(".wcpt"))) {
      return;
    }

    $row.trigger("select_variation", {
      variation_id: $this.val(),
      complete_match: $selected.hasClass("wcpt-complete_match"),
      attributes: $selected.attr("data-wcpt-attributes")
        ? JSON.parse($selected.attr("data-wcpt-attributes"))
        : "",
      variation: $selected.attr("data-wcpt-variation")
        ? JSON.parse($selected.attr("data-wcpt-variation"))
        : "",
      variation_found: !!$selected.attr("value"),
      variation_selected: !!$selected.attr("value"),
      variation_available:
        !$selected.is(":disabled") && !!$selected.attr("value"),
    });
  });

  //-- -- update from radio
  $("body").on("change", ".wcpt-variation-radio", function (e) {
    var $this = $(this),
      $wrapper = $this.closest(".wcpt-select-variation"),
      $row = $this.closest(".wcpt-row");

    if (!wcpt_is_real_container($this.closest(".wcpt"))) {
      return;
    }

    if ($this.is(":checked")) {
      $row.trigger("select_variation", {
        variation_id: $this.val(),
        complete_match: $wrapper.hasClass("wcpt-complete_match"),
        attributes: JSON.parse($wrapper.attr("data-wcpt-attributes")),
        variation: JSON.parse($wrapper.attr("data-wcpt-variation")),
        variation_found: true,
        variation_selected: true,
        variation_available: !$this.is(":disabled"),
      });
    }
  });

  //-- -- update from form
  $("body").on(
    "woocommerce_variation_has_changed",
    ".wcpt-row .variations_form",
    function (e) {
      get_select_variation_from_cart_form($(this));
    },
  );

  function get_select_variation_from_cart_form($form) {
    if (window.wcpt_form_reset_flag) {
      // avoid infinite loop
      return;
    }

    var variations = JSON.parse($form.attr("data-product_variations")),
      $row = $form.closest(".wcpt-row"),
      $variation_id = $(".variation_id", $form),
      variation = {},
      attributes = {},
      selected_variation = $variation_id.val();

    $.each(variations, function (index, value) {
      if (parseInt(value["variation_id"]) == selected_variation) {
        variation = value;
        return false;
      }
    });

    var variation_selected = true;
    $(".variations select", $form).each(function () {
      var $this = $(this);
      attributes[$this.attr("name")] = $this.val();

      if (!$this.val()) {
        variation_selected = false;
      }
    });

    var variation_available = false;
    if (
      variation &&
      !$.isEmptyObject(variation) &&
      variation.is_purchasable &&
      variation.is_in_stock &&
      variation.variation_is_visible
    ) {
      variation_available = true;
    }

    $row.trigger("select_variation", {
      variation: variation,
      variation_id: selected_variation,
      complete_match: true,
      attributes: attributes,
      variation_found: !!selected_variation,
      variation_selected: variation_selected,
      variation_available: variation_available,
    });
  }

  // prepare variation options
  function prep_variation_options($new_rows) {
    function mark_row_prep_variation_complete($row) {
      $row.data("wcpt_prep_variation_complete", true);
      $row.trigger("wcpt_row_prep_variation_complete");
    }

    function shouldSkipPrepVariationReset($row) {
      var productId = $row.attr("data-wcpt-product-id"),
        table_id =
          typeof wcpt_util !== "undefined"
            ? wcpt_util.get_table_id($row.closest(".wcpt"))
            : "";

      return !!(
        productId &&
        table_id &&
        typeof window.wcpt_cart_checkbox_persist !== "undefined" &&
        typeof window.wcpt_cart_checkbox_persist.hasPersistedVariableProduct ===
          "function" &&
        window.wcpt_cart_checkbox_persist.hasPersistedVariableProduct(
          table_id,
          productId,
        )
      );
    }

    $($new_rows)
      .filter(".wcpt-product-type-variable")
      .each(function () {
        var $row = $(this),
          $dropdown = $(".wcpt-select-variation-dropdown", $row),
          $radio = $(".wcpt-variation-radio", $row),
          $form = $(".variations_form", $row),
          $options = $dropdown.add($radio).add($form);

        $row.data("wcpt_prep_variation_complete", false);

        // flag availability of options in row
        if ($options.length) {
          $row.data("wcpt_variation_ops", true);
        }

        // trigger 'select_variation'

        // cart form element
        if ($form.length) {
          $form.each(function () {
            var $form = $(this),
              skipPrepReset = shouldSkipPrepVariationReset($row);

            setTimeout(function () {
              // need to match setTimeout in add-to-cart-variation.js that delays form init
              // this init syncs the WC form with WCPT native controls including add-to-cart button
              if (!skipPrepReset) {
                $form.find("select").first().change();
              }
              mark_row_prep_variation_complete($row);
            }, 200);
          });

          // select variation element

          // -- dropdown
        } else if ($dropdown.length) {
          if (!shouldSkipPrepVariationReset($row)) {
            $dropdown.trigger("change");
          }
          mark_row_prep_variation_complete($row);

          // -- radio
        } else if ($radio.length) {
          if (!shouldSkipPrepVariationReset($row)) {
            var $checked = $radio.filter(":checked");
            if ($checked.length) {
              $checked.trigger("change");
            } else {
              $row.trigger("select_variation", {
                variation_id: false,
                complete_match: false,
                attributes: false,
                variation: false,
                variation_found: false,
                variation_selected: false,
                variation_available: false,
              });
            }
          }
          mark_row_prep_variation_complete($row);
        } else {
          mark_row_prep_variation_complete($row);
        }
      });
  }

  // lazy loaded product image
  function handle_product_image_lazy_load($product_image_wrapper) {
    if (
      $product_image_wrapper.length &&
      !$product_image_wrapper.hasClass("wcpt-awaiting-image-lazy-load")
    ) {
      $product_image_wrapper.addClass("wcpt-awaiting-image-lazy-load");

      $product_image_wrapper[0].addEventListener(
        "load",
        function (event) {
          if (
            event.target.tagName === "IMG" &&
            $product_image_wrapper.hasClass("wcpt-awaiting-image-lazy-load")
          ) {
            $product_image_wrapper.removeClass("wcpt-awaiting-image-lazy-load");

            var $row = wcpt_get_original_row(
                $product_image_wrapper.closest(".wcpt-row"),
              ),
              data = $row.data(),
              $product_image = $product_image_wrapper.find(".wp-post-image");

            $row.data("wcpt_default_image", $product_image[0].outerHTML);

            if (
              !$.isEmptyObject(data.wcpt_variation) &&
              $product_image.length &&
              data.wcpt_variation.image &&
              data.wcpt_variation.image.src
            ) {
              $product_image.attr({
                src: data.wcpt_variation.image.src,
                srcset: data.wcpt_variation.image.srcset
                  ? data.wcpt_variation.image.srcset
                  : "",
              });

              if ($product_image_wrapper.hasClass("wcpt-lightbox-enabled")) {
                $product_image_wrapper.attr(
                  "data-wcpt-lightbox",
                  data.wcpt_variation.image.full_src,
                );
              }

              if (
                $product_image_wrapper.hasClass(
                  "wcpt-product-image-wrapper--offset-zoom-enabled",
                )
              ) {
                $product_image_wrapper.attr(
                  "data-wcpt-offset-zoom-image-src",
                  data.variation.image.full_src,
                );
              }
            }
          }
        },
        true,
      );
    }
  }

  if (window.innerWidth < 1200) {
    $("body").on("contextmenu", ".wcpt-noselect", function () {
      return false;
    });
  }

  /**
   * Device interaction type detection
   * Sets appropriate mouse event types based on device capabilities
   */
  if ("ontouchstart" in document.documentElement) {
    var mousedown = "touchstart",
      mouseup = "touchend";
  } else {
    var mousedown = "mousedown",
      mouseup = "mouseup";
  }

  /**
   * Quantity Controller Module
   *
   * This module handles quantity input functionality for WooCommerce product tables,
   * including touch screen support, increment/decrement controls, validation, and
   * cross-table synchronization.
   */

  /**
   * Touch Screen Handler
   * Automatically moves cursor to end of input field on touch devices
   * for better user experience when editing quantities
   */
  $("body").on("touchend", ".wcpt-quantity .qty", function () {
    var $this = $(this),
      _ = this;
    if (!$this.is(":focus")) {
      $this.one("focus", function () {
        var val = _.value;
        _.value = "";
        setTimeout(function () {
          _.value = val;
        }, 1);
      });
    }
  });

  /**
   * Quantity Controller Click Handler
   * Manages increment/decrement button interactions including:
   * - Initial value changes
   * - Continuous increment/decrement on hold
   * - Min/max boundary enforcement
   * - Touch device support
   */
  $("body").on("click", ".wcpt-qty-controller", handleQuantityChange);
  $("body").on("wcptPressing", ".wcpt-qty-controller", handleQuantityChange);
  $("body").on("dblclick", ".wcpt-qty-controller", function (e) {
    e.preventDefault();
  });

  function handleQuantityChange(e) {
    var $this = $(this),
      $wrapper = $this.closest(".wcpt-quantity"),
      $qty = $wrapper.find(".qty"),
      visualMin = $qty.attr("min") ? $qty.attr("min") : 0,
      realMin = $qty.attr("data-wcpt-min")
        ? $qty.attr("data-wcpt-min")
        : visualMin,
      max = $qty.attr("max") ? $qty.attr("max") : false,
      step = $qty.attr("step") ? $qty.attr("step") : 1,
      val = $qty.val() > -1 ? $qty.val() : visualMin;

    if ($wrapper.hasClass("wcpt-disabled")) {
      return;
    }

    if ($this.hasClass("wcpt-disabled")) {
      return;
    }

    if (step % 1 === 0) {
      visualMin = parseInt(visualMin);
      realMin = parseInt(realMin);
      max = parseInt(max);
      step = parseInt(step);
      val = parseInt(val);
    } else {
      visualMin = parseFloat(visualMin);
      realMin = parseFloat(realMin);
      max = parseFloat(max);
      step = parseFloat(step);
      val = parseFloat(val);
    }

    if (isNaN(val)) {
      val = 0;
    }

    // update quantity value
    if ($this.hasClass("wcpt-plus")) {
      var next = (val * 1e12 + step * 1e12) / 1e12;
      // If increasing from below realMin, jump to realMin
      if (val < realMin && next >= visualMin) {
        next = realMin;
      }
    } else {
      // wcpt-minus
      var next = (val * 1e12 - step * 1e12) / 1e12;
      // If decreasing from above or equal to realMin, drop straight to visualMin or 0
      if (val >= realMin && next < realMin) {
        next = visualMin > 0 ? 0 : visualMin;
      } else if (next < visualMin) {
        next = 0;
      }
    }
    $qty.val(next).change();

    limit_qty_controller($wrapper);
  }

  function startContinuousQuantityChange(e) {
    $("body").addClass("wcpt-noselect--qty-increment");
  }

  function stopContinuousQuantityChange(e) {
    $("body").removeClass("wcpt-noselect--qty-increment");
  }

  /**
   * Quantity Input Validator
   * Ensures quantity values respect:
   * - Minimum and maximum limits
   * - Step increments
   * - Initial value rules
   * @param {Event} e - Change event
   */
  $("body").on(
    "change",
    ".wcpt-quantity .qty",
    function qty_controller_validate(e) {
      var $this = $(this),
        min = $this.attr("min") ? parseFloat($this.attr("min")) : 0,
        max =
          $this.attr("max") !== undefined && $this.attr("max") !== ""
            ? parseFloat($this.attr("max"))
            : 1e12,
        initial = $this.attr("data-wcpt-initial-value"),
        step = $this.attr("step") ? parseFloat($this.attr("step")) : 1,
        raw = $this.val(),
        val = parseFloat(raw);

      // Empty field only — do not treat 0 as empty (OOS uses 0 with max 0).
      if (raw === "" || isNaN(val)) {
        if (initial === "min") {
          $this.val(!isNaN(max) && max < min ? Math.max(0, max) : min);
        } else if (initial === "empty") {
          $this.val("");
        } else if (initial === "0") {
          $this.val("0");
        }
        val = parseFloat($this.val());
      }

      // enforce min
      if (val && val < min) {
        $this.val(min);
        val = min;
      }

      // enforce max
      if (!isNaN(val) && val > max) {
        $this.val(max);
        val = max;
      }

      // enforce step
      if (val && (val * 1e12) % (step * 1e12)) {
        var _val = val * 1e12,
          _step = step * 1e12,
          new_val = (_val + _step - (val % step) * 1e12) / 1e12;

        $this.val(new_val);
      }

      limit_qty_controller($(this).parent());
    },
  );

  /**
   * Enter Key Cart Addition Handler
   * Allows users to press Enter while focused on quantity input
   * to trigger the add-to-cart action for that product
   *
   * @param {KeyboardEvent} e - Keyboard event object
   */
  $("body").on("keypress", ".wcpt-quantity .qty", function (e) {
    if (e.keyCode == 13) {
      var $rows = get_product_rows($(this));
      $rows.find('.wcpt-button[data-wcpt-link-code^="cart"]').eq(0).click();
    }
  });

  /**
   * Quantity Controller State Manager
   * Updates the enabled/disabled state of increment/decrement buttons based on:
   * - Current quantity value
   * - Minimum and maximum limits
   * - Step size
   * @param {jQuery} $qty_wrapper - The quantity input wrapper element
   */
  function limit_qty_controller($qty_wrapper) {
    $qty_wrapper.each(function () {
      var $this = $(this),
        $minus = $this.children(".wcpt-minus"),
        $plus = $this.children(".wcpt-plus"),
        $qty = $this.find(".qty");

      if ($this.hasClass("wcpt-disabled")) {
        $minus.addClass("wcpt-disabled");
        $plus.addClass("wcpt-disabled");
        return;
      }

      var initial = $qty.attr("data-wcpt-initial-value"),
        min = $qty.attr("min") ? parseFloat($qty.attr("min")) : 1,
        max = $qty.attr("max") ? parseFloat($qty.attr("max")) : false,
        step = $qty.attr("step") ? parseFloat($qty.attr("step")) : 1,
        val = parseFloat($qty.val());

      if (!val || isNaN(val)) {
        val = 0;
      }

      if (-1 !== $.inArray(initial, ["empty", "0"])) {
        min = 0;
      }

      $minus.removeClass("wcpt-disabled");
      if (val - step < min) {
        $minus.addClass("wcpt-disabled");
      }

      $plus.removeClass("wcpt-disabled");
      if (false !== max && val + step > max) {
        $plus.addClass("wcpt-disabled");
      }
    });
  }

  /**
   * Initial Quantity Value Handler
   * Sets up initial quantity values after table load based on configuration:
   * - Can set to minimum value
   * - Can set to empty
   * - Can set to zero
   * - Triggers appropriate events for other components
   */
  $("body").on(
    "wcpt_after_every_load.wcpt_initial_qty_update",
    ".wcpt",
    function () {
      var $this__container = $(this),
        $target_qty_elms = $(
          '.wcpt-quantity input[type="number"].qty',
          wcpt_util.get_uninit_rows($this__container),
        );

      $target_qty_elms.each(function () {
        var $this__input = $(this),
          initial_value = $this__input.attr("data-wcpt-initial-value");

        if (initial_value === "0") {
          $this__input.val(0);
        } else if (initial_value === "empty") {
          $this__input.val("");
        } else if (initial_value === "min") {
          var min = $this__input.attr("min")
              ? parseFloat($this__input.attr("min"))
              : 1,
            maxAttr = $this__input.attr("max"),
            max =
              maxAttr !== undefined && maxAttr !== ""
                ? parseFloat(maxAttr)
                : NaN;
          // OOS: max is 0 — don't leave purchase min in the field (WC page-load
          // script will also re-bump value if min stays above max).
          if (!isNaN(max) && max < min) {
            $this__input.attr("min", Math.max(0, max));
            $this__input.val(Math.max(0, max));
          } else {
            $this__input.val(min);
          }
        }

        $this__input
          .trigger("wcpt_updating_initial_quantity")
          .trigger("change")
          .trigger("wcpt_initial_quantity_updated");
      });
    },
  );

  /**
   * Quantity Error Handler
   * Manages error states and visual feedback for:
   * - Values below minimum
   * - Values above maximum
   * - Invalid step increments
   * Updates associated cart buttons accordingly
   */
  $("body").on("keyup change", ".wcpt-quantity .qty", function (e) {
    var $this = $(this),
      max = $this.attr("max") ? parseFloat($this.attr("max")) : 1e9,
      min = $this.attr("min") ? parseFloat($this.attr("min")) : 1,
      step = $this.attr("step") ? parseFloat($this.attr("step")) : 1,
      val = isNaN(parseFloat($this.val())) ? 0 : parseFloat($this.val()),
      $wrapper = $this.closest(".wcpt-quantity");

    $wrapper.removeClass(
      "wcpt-quantity-error wcpt-quantity-error--min wcpt-quantity-error--max wcpt-quantity-error--step",
    );

    if (!val) {
      return;
    }

    if (val < min) {
      $wrapper.addClass("wcpt-quantity-error wcpt-quantity-error--min");
    } else if (val > max) {
      $wrapper.addClass("wcpt-quantity-error wcpt-quantity-error--max");
    } else if ((val * 1e12) % (step * 1e12)) {
      $wrapper.addClass("wcpt-quantity-error wcpt-quantity-error--step");
    }

    var $row = $this.closest(".wcpt-row"),
      $button = $row.find('.wcpt-button[data-wcpt-link-code^="cart_"]');

    if ($wrapper.hasClass("wcpt-quantity-error")) {
      disable_button($button, "wcpt-quantity-input-error");
    } else {
      enable_button($button, "wcpt-quantity-input-error");
    }

    limit_qty_controller($wrapper);
  });

  /**
   * Cross-Table Quantity Synchronization Handler
   * Ensures quantity values remain synchronized across:
   * - Multiple instances of the same product in different tables
   * - WooCommerce default cart buttons
   * - Custom quantity select dropdowns
   *
   * Updates:
   * - All quantity inputs for the same product
   * - WooCommerce add-to-cart button data attributes
   *
   * @param {Event} e - Change event object
   */
  $("body").on(
    "change",
    ".wcpt-quantity input.qty, select.wcpt-qty-select",
    function (e) {
      var $input = $(this),
        $product_rows = get_product_rows($input),
        $siblings = $product_rows
          .find("input.qty, select.wcpt-qty-select")
          .not(this),
        val = $input.val();

      $siblings.val(val);

      if ($input.closest(".wcpt-add-to-cart-wrapper").length) {
        return;
      }

      var $wc_default_button = $(".add_to_cart_button", $product_rows);
      $wc_default_button.data("quantity", val);
      $wc_default_button.attr("data-quantity", val);
    },
  );

  /**
   * Quantity Input Keyboard Navigation Handler
   * Manages up/down arrow key interactions for quantity adjustments:
   * - ArrowUp: Increments value by step amount
   * - ArrowDown: Decrements value by step amount
   * - Respects min/max boundaries
   * - Handles special cases for real vs visual minimum values
   *
   * @param {KeyboardEvent} e - The keyboard event object
   */
  $("body").on("keydown", ".wcpt-quantity .qty", function (e) {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;

    var $qty = $(this);
    var visualMin = $qty.attr("min") ? parseFloat($qty.attr("min")) : 0;
    var realMin = $qty.attr("data-wcpt-min")
      ? parseFloat($qty.attr("data-wcpt-min"))
      : visualMin;
    var step = $qty.attr("step") ? parseFloat($qty.attr("step")) : 1;
    var currentVal = parseFloat($qty.val()) || 0;

    // Calculate next value
    var next =
      e.key === "ArrowUp"
        ? (currentVal * 1e12 + step * 1e12) / 1e12
        : (currentVal * 1e12 - step * 1e12) / 1e12;

    // Apply same logic as plus/minus buttons
    if (e.key === "ArrowUp") {
      if (currentVal < realMin && next >= visualMin) {
        next = realMin;
      }
    } else {
      // ArrowDown
      if (currentVal >= realMin && next < realMin) {
        next = visualMin > 0 ? 0 : visualMin;
      } else if (next < visualMin) {
        next = 0;
      }
    }

    $qty.val(next).change();
    e.preventDefault();
  });

  /**
   * Handles clicks on disabled cart-related buttons and quantity controls.
   * Shows appropriate error messages when users try to interact with:
   *
   * For variable products:
   * - Products missing variation selection
   * - Products with no matching variations
   * - Products with unavailable variations
   *
   * For simple products:
   * - Out of stock products
   *
   * @param {Event} event - The click event object
   */
  $("body").on(
    "click",
    ".wcpt-plus.wcpt-qty-controller.wcpt-disabled, .wcpt-button-cart_ajax.wcpt-disabled, .wcpt-button-cart_redirect.wcpt-disabled, .wcpt-button-cart_refresh.wcpt-disabled, .wcpt-button-cart_checkout.wcpt-disabled",
    function () {
      var $product_row = $(this).closest(".wcpt-row"),
        product_type = $product_row.attr("data-wcpt-type");

      if (product_type === "variable") {
        var product_data = $product_row.data();

        if (!product_data.wcpt_variation_selected) {
          alert(wcpt_i18n.i18n_make_a_selection_text);
          return;
        }

        if (!product_data.wcpt_variation_found) {
          alert(wcpt_i18n.i18n_no_matching_variations_text);
          return;
        }

        if (
          !product_data.wcpt_variation ||
          !product_data.wcpt_variation.is_in_stock
        ) {
          alert(wcpt_i18n.i18n_unavailable_variation_text);
          return;
        }
      } else if ($product_row.hasClass("wcpt-out-of-stock")) {
        alert(wcpt_i18n.i18n_out_of_stock_text);
      }
    },
  );

  // total
  $("body").on("keyup mouseup change", ".wcpt-quantity .qty", function () {
    update_row_total($(this).closest(".wcpt-row"));
  });

  // -- name your price: ensure qty if name your price is used
  $("body").on(
    "keyup change",
    ".wcpt .wcpt-name-your-price--input",
    function (e) {
      var $nyp = $(this),
        nyp_val = $nyp.val(),
        $rows = wcpt_get_sibling_rows($nyp.closest(".wcpt-row")),
        $qty = $(".wcpt-quantity input.qty", $rows),
        qty_val = $qty.val(),
        $cb = $(".wcpt-cart-checkbox ", $rows);

      nyp_validate($nyp);

      // added val - add qty
      if (nyp_val && !qty_val) {
        $qty.val($qty.attr("min"));

        // removed val - remove qty
      } else if (!nyp_val && qty_val) {
        var inital_val_type = $qty.attr("data-wcpt-nyp-initial-value"),
          val = $qty.attr("min");

        if (inital_val_type === "empty") {
          val = "";
        } else if (inital_val_type === "0") {
          val = "0";
        }

        $qty.val(val);
      }

      update_row_total($(this).closest(".wcpt-row"));

      if ($qty.length) {
        $qty.change();
      } else if ($cb.length) {
        $rows.trigger("wcpt_checkbox_change", !!$nyp.val());
      }
    },
  );

  function update_row_total($row, force_qty) {
    var $rows = $row,
      $qty = $rows.find(".wcpt-quantity .qty").eq(0),
      qty = $qty.length ? parseFloat($qty.val() ? $qty.val() : 0) : 1,
      $total = $(".wcpt-total", $rows),
      $cb = $(".wcpt-cart-checkbox ", $rows),
      prev_total = parseFloat($total.attr("data-wcpt-in-cart-total") || 0),
      price = $rows.attr("data-wcpt-price")
        ? parseFloat($rows.attr("data-wcpt-price"))
        : 0,
      total = 0;

    if (force_qty) {
      qty = force_qty;
    }

    // variable
    if ($rows.hasClass("wcpt-product-type-variable")) {
      if (
        $rows.data("wcpt_variation_found") &&
        $rows.data("wcpt_variation") &&
        $rows.data("wcpt_variation").display_price
      ) {
        price = unformat_price_figure(
          $rows.data("wcpt_variation").display_price,
        );
      } else {
        price = 0;
      }
    }

    // name your price
    if ($row.hasClass("wcpt-product-has-name-your-price")) {
      var $nyp = $(".wcpt-name-your-price--input", $rows);
      if ($nyp.filter(":visible").length) {
        // variable product compatibility
        price = $nyp.val() ? parseFloat($nyp.val()) : 0;
      }
    }

    total = (qty * price).toFixed(2);

    // if checkbox is unchecked and qty is not min then no total
    if (
      $cb.length &&
      !$rows.data("wcpt_checked") &&
      $qty.attr("data-wcpt-initial-value") !== "min"
    ) {
      total = 0;
    }

    $total.each(function () {
      var $this = $(this),
        _total = total;

      if ($this.hasClass("wcpt-total--include-total-in-cart")) {
        _total = parseFloat(_total) + parseFloat(prev_total);
      }

      if (parseFloat(_total)) {
        $this
          .removeClass("wcpt-total--empty")
          .find(".wcpt-amount")
          .text(format_price_figure(_total));
      } else {
        $this.addClass("wcpt-total--empty");
      }
    });

    $row.data("wcpt-total", total);

    $row.trigger("wcpt_total_updated");
  }

  // audio player
  $("body").on("click", ".wcpt-player__button", function () {
    var $button = $(this),
      $container = $button.closest(".wcpt-player"),
      src = $container.attr("data-wcpt-src"),
      loop = $container.attr("data-wcpt-loop"),
      $el = $container.data("wcpt-media-el");

    if (!$el) {
      $el = $('<audio class="wcpt-audio-elm" src="' + src + '"></audio>');
      $container.append($el);
      $container.data("wcpt-media-el", $el);

      if (loop) {
        $el.prop("loop", true);
      } else {
        $el.on("ended", function () {
          $container.toggleClass("wcpt-player--playing");
        });
      }
    }

    if ($button.hasClass("wcpt-player__play-button")) {
      $el[0].play();

      if (!$container.hasClass("wcpt-media-loaded")) {
        $el.on("canplay", function () {
          $container.addClass("wcpt-media-loaded");
        });
      }

      $("audio.wcpt-audio-elm")
        .not($el)
        .each(function () {
          this.currentTime = 0;
          this.pause();
        });

      // pause others
      var $other_players = $(".wcpt-player.wcpt-player--playing").not(
        $container,
      );
      $other_players.find(".wcpt-player__playing-button").click();
    } else if ($button.hasClass("wcpt-player__pause-button")) {
      $el[0].pause();
    } else if ($button.hasClass("wcpt-player__stop-button")) {
      $el[0].pause();
      $el[0].currentTime = 0;
    }

    $container.toggleClass("wcpt-player--playing");
  });

  // term click
  // -- trigger filter
  $("body").on("click", ".wcpt-trigger_filter > [data-wcpt-slug]", function () {
    var $this = $(this),
      slug = $this.attr("data-wcpt-slug"),
      taxonomy = $this.parent().attr("data-wcpt-taxonomy"),
      $container = $this.closest(".wcpt"),
      $nav = $container.find(".wcpt-navigation"),
      $option = $nav.find(
        '[data-wcpt-taxonomy="' +
          taxonomy +
          '"] [data-wcpt-slug="' +
          slug +
          '"]',
      ),
      $input = $("input", $option);

    if (!$option.length) {
      return;
    }

    // $nav.addClass("wcpt-force-hide-dropdown-menus");
    $input.prop("checked", !$input.prop("checked"));
    $nav.first().trigger("change");
  });
  // -- archive redirect
  $("body").on(
    "click",
    ".wcpt-archive_redirect > [data-wcpt-slug]",
    function () {
      var $this = $(this),
        url = $this.attr("data-wcpt-archive-url");
      if (!$this.is("a")) {
        window.location = url;
      }
    },
  );

  // remove
  $("body").on(
    "click",
    ".wcpt-row:not(.wcpt-removing-product) .wcpt-remove:not(.wcpt-disabled)",
    function () {
      var $this = $(this),
        $row = ($product_row = get_product_rows($this)),
        product_id = $row.attr("data-wcpt-product-id"),
        variation_id = $row.attr("data-wcpt-variation-id"),
        params = {
          payload: {
            products: {},
            variations: {},
            overwrite_cart_qty: true,
          },
        };

      if ($this.hasClass("wcpt-refresh-enabled")) {
        params.redirect = window.location.href;
      }

      params.payload.products[product_id] = 0;

      // variation
      if (variation_id) {
        params.payload.variations[product_id] = {};
        params.payload.variations[product_id][variation_id] = 0;
      }

      // variable product
      if ($row.hasClass("wcpt-product-type-variable")) {
        params.payload.variations[product_id] = $.extend(
          {},
          wcpt_cart_result_cache.in_cart[product_id],
        );
        $.each(
          params.payload.variations[product_id],
          function (variation_id, qty) {
            params.payload.variations[product_id][variation_id] = 0;
          },
        );
      }

      wcpt_cart(params);
    },
  );

  // toggle content (show more / less)
  $("body").on("click", ".wcpt-toggle-trigger", function (e) {
    e.preventDefault();
    var $this = $(this);
    $this.closest(".wcpt-toggle-enabled").toggleClass("wcpt-toggle");
  });

  // freeze table selectors for originals
  function wcpt_get_container_original_table($container) {
    return $container.find(".wcpt-table:visible").not(".frzTbl-clone-table");
  }

  // get sibling tables under freeze table
  function wcpt_get_sibling_tables($table) {
    var $freeze_table = $table.closest(".frzTbl");
    if (!$freeze_table.length) {
      return $table;
    }

    return $(".wcpt-table", $freeze_table);
  }

  // get sibling rows under freeze table
  window.wcpt_get_sibling_rows = function ($row) {
    var $freeze_table = $row.closest(".frzTbl");
    if (!$freeze_table.length) {
      return $row;
    }

    var product_id = $row.attr("data-wcpt-product-id"),
      variation_id = $row.attr("data-wcpt-variation-id"),
      row_selector;

    if (variation_id) {
      row_selector =
        '[data-wcpt-variation-id="' +
        variation_id +
        '"].wcpt-row.wcpt-product-type-variation';
    } else {
      row_selector =
        '[data-wcpt-product-id="' +
        product_id +
        '"].wcpt-row:not(.wcpt-product-type-variation)';
    }

    return $(row_selector, $freeze_table);
  };

  // get original row under freeze table
  function wcpt_get_original_row($row) {
    var $original = $row,
      $sibling_rows = wcpt_get_sibling_rows($row);

    $sibling_rows.each(function () {
      var $candidate = $(this);
      if (!$candidate.closest("table").hasClass("frzTbl-clone-table")) {
        $original = $candidate;
        return false;
      }
    });

    return $original;
  }

  // unique key per row (variation first, then product)
  function wcpt_get_row_key($row) {
    var variationId = $row.data("wcpt_variation_id");
    if (variationId) {
      return "v:" + String(variationId);
    }
    var variationIdAttr = $row.attr("data-wcpt-variation-id");
    if (variationIdAttr) {
      return "v:" + String(variationIdAttr);
    }
    var productId = $row.attr("data-wcpt-product-id");
    if (productId) {
      return "p:" + String(productId);
    }
    return "";
  }

  window.wcpt_get_original_row = wcpt_get_original_row;
  window.wcpt_get_row_key = wcpt_get_row_key;

  // checkbox

  // -- $cb 'change' handler -> triggers '_wcpt_checkbox_change' on $row
  $("body").on("change", ".wcpt-cart-checkbox", function (e) {
    var $this = $(this),
      $row = $this.closest(".wcpt-row");

    $row.trigger("_wcpt_checkbox_change", $this.prop("checked"));
  });

  // -- $row '_wcpt_checkbox_change' handler -> triggers 'wcpt_checkbox_change' on original $row, sets same state on sibling $cb
  $("body").on("_wcpt_checkbox_change", ".wcpt-row", function (e, state) {
    var $this = $(this),
      $original_row = wcpt_get_original_row($this),
      $table = $original_row.closest("table"),
      $sibling_rows = wcpt_get_sibling_rows($this),
      $sibling_cbs = $(".wcpt-cart-checkbox", $sibling_rows);

    // unnecessary trigger
    if (!$sibling_cbs.length || !$sibling_cbs.not(":disabled").length) {
      return;
    }

    // $row .data()-> state
    $original_row.data("wcpt_checked", state);

    // $table .data()-> checked_rows
    var $table_checked_rows = $table.data("wcpt_checked_rows")
      ? $table.data("wcpt_checked_rows")
      : $();

    if (state) {
      $table_checked_rows = $table_checked_rows.add($original_row);
    } else {
      $table_checked_rows = $table_checked_rows.not($original_row);
    }

    $table.data("wcpt_checked_rows", $table_checked_rows);

    // publish event
    $original_row.trigger("wcpt_checkbox_change", state);
  });

  // -- 'wcpt_checkbox_change' handler -> set the same state on siblings rows' $cb and data on sibling rows
  $("body").on("wcpt_checkbox_change", ".wcpt-row", function (e, state) {
    var $this = $(this),
      $sibling_rows = wcpt_get_sibling_rows($this),
      $sibling_cbs = $(".wcpt-cart-checkbox", $sibling_rows);

    $sibling_rows.data("wcpt_checked", state);
    $sibling_cbs.prop("checked", state);
  });

  // -- row html class
  $("body").on("wcpt_checkbox_change", ".wcpt-row", function (e, state) {
    var $this = $(this),
      $original_row = wcpt_get_original_row($this),
      $sibling_rows = wcpt_get_sibling_rows($this),
      html_class = "wcpt-row--checked";

    if ($original_row.data("wcpt_checked")) {
      $sibling_rows.addClass(html_class);
    } else {
      $sibling_rows.removeClass(html_class);
    }
  });

  // -- select variation
  $("body").on("select_variation", ".wcpt-row", function (e) {
    var $this = $(this),
      selected_variation = $this.data("wcpt_variation"),
      $cb = $this.find(".wcpt-cart-checkbox");

    // reset
    $cb.removeAttr("disabled");
    $cb.removeClass("wcpt-disabled");

    if (
      !selected_variation ||
      $.isEmptyObject(selected_variation) ||
      (!selected_variation.is_in_stock && !selected_variation.is_on_backorder)
    ) {
      $this.trigger("wcpt_checkbox_change", false);
      $cb.attr("disabled", true);
      $cb.addClass("wcpt-disabled");
    }
  });

  // -- qty
  // -- -- '.qty' change handler -> trigger '_wcpt_checkbox_change' on $row
  setTimeout(function () {
    // too many 3rd party modules trigger $qty at page load
    $("body").on(
      "change",
      ".wcpt input.qty, .wcpt select.wcpt-qty-select",
      function (e) {
        var $this = $(this),
          $row = $this.closest(".wcpt-row"),
          $original_row = wcpt_get_original_row($row);

        if (
          $this.closest("form.cart").length ||
          // don't permit auto-check when initial-val is min
          ($this.attr("data-wcpt-initial-value") === "min" &&
            !$original_row.data("wcpt_checked"))
        ) {
          return;
        }

        $original_row.trigger(
          "_wcpt_checkbox_change",
          !!parseFloat($this.val()),
        );
      },
    );
  }, 1);

  // -- -- raise qty to min or reduce to initial qty upon 'wcpt_checkbox_change'
  $("body").on("wcpt_checkbox_change", ".wcpt-row", function (e, state) {
    var $this = $(this),
      $sibling_rows = wcpt_get_sibling_rows($this),
      $sibling_qty = $("input.qty, select.wcpt-qty-select", $sibling_rows),
      $sibling_qty_wrappers = $(".wcpt-quantity", $sibling_rows);

    $sibling_qty.each(function () {
      var $this = $(this),
        val = $this.val(),
        min = $this.attr("data-wcpt-min")
          ? parseFloat($this.attr("data-wcpt-min"))
          : $this.attr("min"),
        initial_qty = $this.attr("data-wcpt-initial-value");

      if (state) {
        if (!val || val === "0" || isNaN(val)) {
          val = min;
        }
      } else {
        if (initial_qty == "empty") {
          val = "";
        } else if (initial_qty == "0") {
          val = 0;
        } else {
          val = min;
        }
      }

      $this.val(val);
    });

    limit_qty_controller($sibling_qty_wrappers);
  });

  // -- -- update total upon 'wcpt_checkbox_change'
  $("body").on("wcpt_checkbox_change", ".wcpt-row", function (e, state) {
    var $this = $(this),
      $sibling_rows = wcpt_get_sibling_rows($this);

    update_row_total($sibling_rows);
  });

  // -- 'wcpt_checkbox_change' handler -> create / update / hide '.wcpt-cart-checkbox-trigger' button
  $("body").on("wcpt_checkbox_change", ".wcpt-row", wcpt_checkbox_trigger_init);

  // Also refresh the global trigger after each layout (e.g. AJAX pagination)
  $("body").on("wcpt_layout", ".wcpt", function () {
    wcpt_checkbox_trigger_init();
  });

  function wcpt_checkbox_trigger_init() {
    // global floating checkbox trigger (across all tables on the page)
    // setup / show trigger
    var $checkbox_trigger = $(".wcpt-cart-checkbox-trigger");

    if (!$checkbox_trigger.length) {
      var html = $("#tmpl-wcpt-cart-checkbox-trigger").html();
      $checkbox_trigger = $(html).appendTo("body");
    } else {
      $checkbox_trigger.removeClass("wcpt-hide");
    }

    // aggregate selection across ALL tables on the page,
    // using the per-container cross-page state on each $wcpt
    var totalQty = 0,
      totalCost = 0;

    $(".wcpt").each(function () {
      var $container = $(this),
        table_id =
          typeof wcpt_util !== "undefined"
            ? wcpt_util.get_table_id($container)
            : "",
        tableState = $container.data("wcpt_all_checked") || {};

      if (
        table_id &&
        window.wcpt_cart_checked_state &&
        window.wcpt_cart_checked_state[table_id]
      ) {
        tableState = window.wcpt_cart_checked_state[table_id];
      }

      if (!tableState || typeof tableState !== "object") {
        return;
      }

      Object.keys(tableState).forEach(function (key) {
        var entry = tableState[key];
        if (!entry) {
          return;
        }

        var q = !isNaN(parseFloat(entry.qty)) ? parseFloat(entry.qty) : 1,
          t = !isNaN(parseFloat(entry.total)) ? parseFloat(entry.total) : 0;

        totalQty = (totalQty * 1e12 + q * 1e12) / 1e12;
        totalCost = (totalCost * 1e12 + t * 1e12) / 1e12;
      });
    });

    if (!totalQty) {
      $checkbox_trigger.hide();
      return;
    }

    $checkbox_trigger
      .data({
        wcpt_qty: totalQty,
        wcpt_cost: totalCost,
      })
      .find(".wcpt-total-selected")
      .text(totalQty)
      .end()
      .find(".wcpt-total-selected-cost")
      .text(format_price_figure(totalCost));

    $checkbox_trigger
      .trigger("wcpt_checkbox_trigger_updating")
      .show()
      .trigger("wcpt_checkbox_trigger_updated");
  }

  window.wcpt_checkbox_trigger_init = wcpt_checkbox_trigger_init;

  // -- heading
  // -- -- check all $cb in table via $heading_cb '.wcpt-cart-checkbox-heading'
  $("body").on("click", ".wcpt-cart-checkbox-heading", function () {
    var $this = $(this),
      state = $this.prop("checked"),
      $container = $this.closest(".wcpt"),
      $table = wcpt_get_container_original_table($container),
      $rows = $(".wcpt-row", $table);

    // Trigger change so the persisted selection is saved or removed.
    // Setting checked on the row alone leaves the total and later pages stale.
    $(".wcpt-cart-checkbox", $rows)
      .filter(function () {
        var $cb = $(this);
        return !$cb.prop("disabled") && $cb.prop("checked") !== state;
      })
      .prop("checked", state)
      .trigger("change", true);

    $("wcpt-cart-checkbox--last-clicked", $table).removeClass(
      "wcpt-cart-checkbox--last-clicked",
    );
  });

  // -- -- auto toggle heading checkbox
  $("body").on("wcpt_checkbox_change", ".wcpt-row", function (e, state) {
    // Debounce multiple calls
    clearTimeout(window.wcpt_cb_heading);
    window.wcpt_cb_heading = setTimeout(function () {
      $(".wcpt").each(function () {
        var $container = $(this),
          $heading_cb = $container.find(".wcpt-cart-checkbox-heading:visible"),
          $checkboxes = $container.find(".wcpt-cart-checkbox"),
          $available_cbs = $checkboxes.filter(":visible").not(":disabled"),
          $checked_cbs = $available_cbs.filter(":checked"),
          all_checked =
            $available_cbs.length &&
            $checked_cbs.length === $available_cbs.length;

        // Always update heading checkbox state
        $heading_cb.prop("checked", all_checked);
      });
    }, 100);
  });

  // -- shift + click
  // -- -- record shift key
  $("body").on("keydown", function (e) {
    if (e.shiftKey) {
      wcpt_shiftKey = true;
      $("body").one("keyup", function (e) {
        wcpt_shiftKey = false;
      });
    }
  });

  // -- -- act upon $cb shift key selected by user
  $("body").on("change", ".wcpt-cart-checkbox", function (e, wcpt_sync) {
    if (wcpt_sync) {
      return false;
    }

    var $this = $(this),
      $table = $this.closest(".wcpt-table"),
      $cb = $(".wcpt-cart-checkbox", $table);
    (($last_clicked = $cb.filter(".wcpt-cart-checkbox--last-clicked")),
      (checked = $this.prop("checked")));

    $last_clicked.removeClass("wcpt-cart-checkbox--last-clicked");
    $this.addClass("wcpt-cart-checkbox--last-clicked");

    if (
      $last_clicked.length &&
      typeof wcpt_shiftKey !== "undefined" &&
      wcpt_shiftKey
    ) {
      var min = Math.min($cb.index($this), $cb.index($last_clicked)),
        max = Math.max($cb.index($this), $cb.index($last_clicked));

      $cb
        .filter(function () {
          var $this = $(this),
            index = $cb.index($this);

          if ($this.prop("disabled")) {
            return false;
          }

          if (index >= min && index <= max) {
            return true;
          } else {
            return false;
          }
        })
        .prop("checked", checked)
        .trigger("change", true);
    }
  });

  // -- select / clear all
  $("body").on(
    "click",
    ".wcpt-add-selected__select-all, .wcpt-add-selected__clear-all",
    function (e) {
      var $this = $(this),
        isSelectAll = $this.hasClass("wcpt-add-selected__select-all"),
        $container = $this.closest(".wcpt"),
        $table = wcpt_get_container_original_table($container),
        $rows = $(".wcpt-row", $table);

      $rows.trigger("_wcpt_checkbox_change", isSelectAll);

      // If this is clear-all, also clear cross-page selection state for this table
      if (!isSelectAll && typeof wcpt_util !== "undefined") {
        var table_id = wcpt_util.get_table_id($container);
        if (table_id) {
          // delegate actual clearing to the persistence module
          $(document).trigger("wcpt_clear_all_checked_for_table", [
            table_id,
            $container,
          ]);

          // ensure the per-container mirror used by the global trigger is cleared
          $container.data("wcpt_all_checked", {});

          // immediately recompute / hide the global floating trigger if needed
          wcpt_checkbox_trigger_init();
        }
      }
      $("wcpt-cart-checkbox--last-clicked", $table).removeClass(
        "wcpt-cart-checkbox--last-clicked",
      );
    },
  );

  // -- -- toggle the buttons
  $("body").on(
    "wcpt_checkbox_change",
    ".wcpt-row",
    update_table_add_selected_to_cart,
  );

  function update_table_add_selected_to_cart() {
    var _ = this;
    setTimeout(function () {
      var $this = $(_),
        $container = $this.closest(".wcpt"),
        $table = wcpt_get_container_original_table($container),
        // cross-page selection state for this table (from persistence module)
        tableState = $container.data("wcpt_all_checked") || {};
      $add_checked = $(".wcpt-add-selected:visible", $container);

      $add_checked.removeClass(
        "wcpt-add-selected--unselected wcpt-add-selected--single-item-selected",
      );

      var keys = Object.keys(tableState),
        totalQty = 0,
        totalCost = 0;

      if (keys.length) {
        // derive total quantity and total cost across all pages from persisted state
        keys.forEach(function (k) {
          var entry = tableState[k];
          if (!entry) {
            return;
          }
          var q = !isNaN(parseFloat(entry.qty)) ? parseFloat(entry.qty) : 1,
            t = !isNaN(parseFloat(entry.total)) ? parseFloat(entry.total) : 0;

          totalQty = (totalQty * 1e12 + q * 1e12) / 1e12;
          totalCost = (totalCost * 1e12 + t * 1e12) / 1e12;
        });

        $(".wcpt-total-selected", $add_checked).text(totalQty);
        $(".wcpt-total-selected-cost .wcpt-amount", $add_checked).text(
          format_price_figure(totalCost),
        );

        if (totalQty == 1) {
          $add_checked.addClass("wcpt-add-selected--single-item-selected");
        }
      } else {
        // nothing selected across any page
        $add_checked.addClass("wcpt-add-selected--unselected");
        $(".wcpt-total-selected", $add_checked).text(0);
        $(".wcpt-total-selected-cost .wcpt-amount", $add_checked).text(
          format_price_figure(0),
        );
      }
    }, 100);
  }

  // price decimal
  function format_price_figure(price) {
    price = parseFloat(price);

    // remove decimal if it is unnecessary ie .00
    if (price !== parseInt(price)) {
      price = parseFloat(price).toFixed(wcpt_params.price_decimals);
    } else {
      price = parseInt(price);
    }

    // decimal separator
    price = (price + "").replace(".", wcpt_params.price_decimal_separator);

    // thousands separator
    var decimal_split = price.split(wcpt_params.price_decimal_separator);
    ((non_decimal = decimal_split[0].toString()), (decimal = decimal_split[1]));

    if (non_decimal.length > 3) {
      formatted_non_decimal =
        non_decimal.slice(0, -3) +
        wcpt_params.price_thousand_separator +
        non_decimal.slice(-3);
      price =
        formatted_non_decimal +
        (decimal ? wcpt_params.price_decimal_separator + decimal : "");
    }

    return price;
  }

  function unformat_price_figure(price) {
    price = price.toString();

    // remove thousands separator
    price = price.replace(wcpt_params.price_thousand_separator, "");

    // replace decimal separator
    price = price.replace(wcpt_params.price_decimal_separator, ".");

    return parseFloat(price);
  }

  // follow wc settings for price display
  function format_price(num) {
    if (!num && num !== "0" && num !== 0) {
      return "";
    }

    return wcpt_params.price_format
      .replace("%1$s", wcpt_params.currency_symbol)
      .replace("%2$s", format_price_figure(num));
  }

  // -- add to cart
  $("body").on(
    "click",
    ".wcpt-cart-checkbox-trigger, .wcpt-cart-checkbox-trigger--local",
    wcpt_cart_checkbox,
  );
  function wcpt_cart_checkbox() {
    var $this = $(this),
      products = {},
      variations = {},
      attributes = {},
      addons = {},
      measurement = {},
      nyp = {}, // name your price
      $checked_rows = $(),
      $table = $(),
      tableContainersById = {};

    if ($this.hasClass("wcpt-cart-checkbox-trigger")) {
      // global
      var $container = $(".wcpt");

      $container.each(function () {
        var $c = $(this),
          table_id =
            typeof wcpt_util !== "undefined"
              ? wcpt_util.get_table_id($c)
              : false,
          $orig_table = wcpt_get_container_original_table($c);

        if (table_id) {
          tableContainersById[table_id] = $c;
        }

        $table = $table.add($orig_table);
      });

      $this.addClass("wcpt-hide");
    } else {
      // local
      var $container = $this.closest(".wcpt"),
        table_id =
          typeof wcpt_util !== "undefined"
            ? wcpt_util.get_table_id($container)
            : false;

      if (table_id) {
        tableContainersById[table_id] = $container;
      }

      $table = wcpt_get_container_original_table($container);
    }

    $table.each(function () {
      var $this = $(this);
      $table_checked_rows = $this.data("wcpt_checked_rows")
        ? $this.data("wcpt_checked_rows")
        : $();

      $checked_rows = $checked_rows.add($table_checked_rows);
    });

    $checked_rows.each(function () {
      var $row = $(this),
        product_id = $row.attr("data-wcpt-product-id"),
        variation_id = false,
        variation_attributes = false,
        $qty = $(".qty, .wcpt-qty-select", $row).first(),
        val = parseFloat($qty.length ? $qty.val() : 1);
      if (isNaN(val)) {
        val = 0;
      }

      if (typeof products[product_id] === "undefined") {
        products[product_id] = val;
      } else {
        products[product_id] += val; // variation
      }

      // variable
      if ($row.hasClass("wcpt-product-type-variable")) {
        var data = $row.data();

        if (
          data.wcpt_variation_selected &&
          data.wcpt_variation_available &&
          data.wcpt_complete_match &&
          data.wcpt_variation_id
        ) {
          variation_id = data.wcpt_variation_id;

          if (data.wcpt_attributes) {
            variation_attributes = data.wcpt_attributes;
          }
        }

        // variation
      } else if ($row.hasClass("wcpt-product-type-variation")) {
        variation_id = $row.attr("data-wcpt-variation-id");
        variation_attributes = JSON.parse(
          $row.attr("data-wcpt-variation-attributes"),
        );
      }

      if (variation_id) {
        if (!variations[product_id]) {
          variations[product_id] = {};
        }

        if (!variations[product_id][variation_id]) {
          variations[product_id][variation_id] = val;
        }

        if (variation_attributes) {
          attributes[variation_id] = variation_attributes;
        }
      }

      // addons
      if (
        $row.hasClass("wcpt-product-has-addons") &&
        wcpt_row_has_inline_addons_form($row)
      ) {
        addons[product_id] = wcpt_get_addons($row);
      }

      // measurement
      if ($row.hasClass("wcpt-product-has-measurement")) {
        measurement[product_id] = wcpt_get_measurement($row);
      }

      // name your price
      if ($row.hasClass("wcpt-product-has-name-your-price")) {
        nyp[product_id] = wcpt_get_nyp($row);
      }
    });

    // Off-page selections from the checkbox persistence module
    if (window.wcpt_cart_checkbox_persist) {
      window.wcpt_cart_checkbox_persist.aggregateOffPageIntoPayload(
        tableContainersById,
        {
          products: products,
          variations: variations,
          attributes: attributes,
        },
      );
      window.wcpt_cart_checkbox_persist.clearTables(tableContainersById);
    }

    // Uncheck all currently checked rows on the page before wcpt_cart,
    // otherwise totals / visual state may be inconsistent.
    $checked_rows.trigger("_wcpt_checkbox_change", false);

    // When every selection was off-page, $checked_rows is empty so the
    // checkbox-change → update_table_add_selected_to_cart path never runs.
    // Refresh the local "Add selected" button(s) from cleared state.
    $.each(tableContainersById, function (id, $c) {
      if ($c && $c.length) {
        update_table_add_selected_to_cart.call($c.get(0));
      }
    });

    var payload = {
      products: products,
      addons: addons,
      measurement: measurement,
      variations: variations,
      attributes: attributes,
      nyp: nyp,
    };

    // mark this cart request as originating from a checkbox-trigger bulk add
    var checkboxScope = $this.hasClass("wcpt-cart-checkbox-trigger")
      ? "global"
      : "local";

    wcpt_cart({
      payload: payload,
      redirect: $this.attr("data-wcpt-redirect-url"),
      external_payload: {
        wcpt_checkbox_bulk: checkboxScope,
      },
    });
  }

  // addons
  // True when addon fields are printed and visible in the row's cart form.
  // Select variation "attribute dropdowns" embeds a cart_form with only attributes
  // visible — hidden addon markup there must not block the product form modal.
  window.wcpt_row_has_inline_addons_form = function ($row) {
    return !!$(
      [
        ".wcpt-add-to-cart-wrapper .prad-addons-wrapper",
        ".wcpt-add-to-cart-wrapper .wc-pao-addon",
        ".wcpt-add-to-cart-wrapper .wc-pao-addons-container",
        ".wcpt-add-to-cart-wrapper #product-addons-total",
        ".wcpt-add-to-cart-wrapper .wcpa_form_outer",
      ].join(", "),
      wcpt_get_sibling_rows($row),
    ).filter(":visible").length;
  };

  window.wcpt_get_addons = function ($row) {
    var $form = $(
        ".wcpt-add-to-cart-wrapper form",
        wcpt_get_sibling_rows($row),
      ),
      addons = {};

    // WooCommerce Custom Product Addons
    var $wcpa_fields = $form.find(".wcpa_form_outer");
    if ($wcpa_fields.length) {
      var $fields = $wcpa_fields,
        $_form = $("<form>");

      $_form
        .append($fields.clone())
        .find("select")
        .each(function () {
          // cloned select needs correct value
          var $this = $(this),
            name = $this.attr("name"),
            value = $fields.find('[name="' + name + '"]select').val();
          $this.val(value);
        });

      $.each($_form.serializeArray(), function (i, field) {
        var field_name = field.name,
          suffix_index = field_name.indexOf("--wcpt");

        if (-1 !== suffix_index) {
          // must be checkbox or radio
          field_name = field_name.substring(0, suffix_index);

          if (field.name.slice(-1) == "]") {
            // checkbox
            if (!addons[field_name]) {
              addons[field_name] = [];
            }
            addons[field_name].push(field.value);
            return;
          } else {
            // radio
            addons[field_name] = field.value;
          }
        } else {
          // other field types
          addons[field_name] = field.value;
        }
      });

      // official WooCommerce Product Addons
    } else {
      $.each($form.serializeArray(), function (i, field) {
        var field_name = field.name;

        if (field_name.slice(-2) == "[]") {
          field_name = field_name.substring(0, field_name.length - 2);
        }

        if (typeof addons[field_name] === "undefined") {
          addons[field_name] = field.value; // add prop
        } else {
          if (typeof addons[field_name] !== "object") {
            // make it an array
            addons[field_name] = [addons[field_name]];
          }
          addons[field_name].push(field.value); // update prop
        }
      });
    }

    return addons;
  };

  // measurement
  window.wcpt_get_measurement = function ($row) {
    var $price_calculator = $(
        ".wcpt-add-to-cart-wrapper form #price_calculator",
        wcpt_get_sibling_rows($row),
      ),
      measurement = {};

    $("input", $price_calculator).each(function () {
      var $this = $(this);
      measurement[$this.attr("name")] = $this.val();
    });

    return measurement;
  };

  // name your price
  window.wcpt_get_nyp = function ($row) {
    var $nyp = get_nyp_input_element($row),
      val = 0;

    if ($nyp.length) {
      val = $nyp.val();
    }

    return val;
  };

  function get_nyp_input_element($row) {
    return $(".wcpt-name-your-price--input", wcpt_get_sibling_rows($row));
  }

  $("body").on("keyup input", ".wcpt-search-filter-options", function (e) {
    var $this = $(this),
      val = $this.val().toLowerCase().trim(),
      $filter = $this.closest(".wcpt-filter"),
      $option = $(".wcpt-dropdown-option", $filter),
      $menu = $this.closest("[data-wcpt-show-more]");

    e.preventDefault();

    // A search should see the whole list, including options behind Show more.
    if ($menu.length && val) {
      $menu
        .find(".wcpt-show-more-hidden")
        .removeClass("wcpt-show-more-hidden")
        .css("display", "");
      $menu.find(".wcpt-filter-show-more").hide();
    }

    if (!val) {
      $option.show();

      $(".wcpt-filter-hierarchy-accordion--open", $filter).removeClass(
        "wcpt-filter-hierarchy-accordion--open",
      );

      $("input[type=radio], input[type=checkbox]", $option).each(function () {
        var $this = $(this);
        if ($this.is(":checked")) {
          $this
            .closest(".wcpt-dropdown-option.wcpt-filter-hierarchy-accordion")
            .addClass("wcpt-filter-hierarchy-accordion--open");
        }
      });
      if ($menu.length) {
        wcpt_refresh_nav_filter_show_more($filter);
      }
      return;
    }

    $option.each(function () {
      var $this = $(this),
        label = $this.text().toLowerCase().trim();
      if (label.indexOf(val) == -1) {
        $this.hide();
      } else {
        $this.show();
        $this
          .closest(".wcpt-dropdown-option.wcpt-filter-hierarchy-accordion")
          .addClass("wcpt-filter-hierarchy-accordion--open");
      }
    });
  });

  // global product search shortcode
  $("body").on(
    "change keydown keyup",
    ".wcpt-global-search__keyword-input",
    function () {
      var $this = $(this),
        $search = $this.closest(".wcpt-global-search");

      if ($this.val()) {
        $search.removeClass("wcpt-global-search--empty");
      } else {
        $search.addClass("wcpt-global-search--empty");
      }
    },
  );

  $(".wcpt-global-search__keyword-input").trigger("change");

  // -- facade
  $("body").on("change", ".wcpt-global-search__category-selector", function () {
    var $this = $(this),
      value = $this.val(),
      $option = $('option[value="' + value + '"]', $this),
      text = $option.text().trim(),
      $facade = $this.siblings(".wcpt-global-search__category-selector-facade");

    $(".wcpt-global-search__category-selector-facade__text", $facade).text(
      text,
    );
  });

  // -- redirect empty
  $("body").on("submit", ".wcpt-global-search__form", function (e) {
    var $this = $(this),
      keyword = $this.find(".wcpt-global-search__keyword-input").val(),
      $select = $this.find(".wcpt-global-search__category-selector"),
      clear_redirect_url = $this.attr("data-wcpt-clear-redirect-url"),
      clear_redirect = $this.attr("data-wcpt-clear-redirect"),
      redirect = $this.attr("data-wcpt-redirect"),
      category = $(".wcpt-global-search__category-selector", $this).val(),
      action = $this.attr("action");

    // select 'All' category
    if (!keyword) {
      if (clear_redirect !== "category") {
        $select.val("").change();
      }

      // redirect
      if (clear_redirect_url) {
        e.preventDefault();
        window.location = clear_redirect_url;
      }
    } else if (redirect == "category" && category) {
      e.preventDefault();
      window.location = wcpt_product_category_links[category] + "?s=" + keyword;
    } else if (redirect == "shop") {
      e.preventDefault();
      var url = action + "?s=" + keyword;
      if (category) {
        url += "&wcpt_search_category=" + category;
      }
      window.location = url;
    } else if (redirect == "search") {
      e.preventDefault();
      var url = action + "?s=" + keyword + "&post_type=product";
      if (category) {
        url += "&wcpt_search_category=" + category;
      }
      window.location = url;
    }
  });

  // -- clear
  $("body").on("click", ".wcpt-global-search__clear", function () {
    var $this = $(this),
      $input = $this.siblings(".wcpt-global-search__keyword-input"),
      $form = $this.closest(".wcpt-global-search__form");
    $input.val("");
    $form.submit();
  });

  // -- focus / blur
  $("body")
    .on("focus", ".wcpt-global-search__keyword-input", function () {
      var $this = $(this),
        $wrapper = $this.parent();
      $wrapper.addClass("wcpt-global-search__keyword-input-wrapper--focus");
    })
    .on("blur", ".wcpt-global-search__keyword-input", function () {
      var $this = $(this),
        $wrapper = $this.parent();
      $wrapper.removeClass("wcpt-global-search__keyword-input-wrapper--focus");
    });

  // cart

  window.wcpt_cart = function (params) {
    // maybe add to pending requests
    if (
      // there has been at least one cart call earlier
      window.wcpt_cart_call_id &&
      // no results cache ie, no call is resolved yet
      (!window.wcpt_cart_result_cache ||
        // the call id in result cache (ie last resolved call) is uneqal to current call id
        window.wcpt_cart_call_id !=
          window.wcpt_cart_result_cache.payload.wcpt_cart_call_id)
    ) {
      !window.wcpt_cart_pending_req_params &&
        (window.wcpt_cart_pending_req_params = {});

      // -- add this req to pending as well and return
      $.extend(true, window.wcpt_cart_pending_req_params, params);
      return;
    }

    // begin / increment the cart call counter
    window.wcpt_cart_call_id = window.wcpt_cart_call_id
      ? window.wcpt_cart_call_id + 1
      : 1;

    var _params = {
      payload: {
        wcpt_cart_call_id: window.wcpt_cart_call_id,
      },
      before: false,
      always: false,
      redirect: false,
      external_payload: {},
    };
    params = $.extend({}, _params, params ? params : {});

    params.payload.wcpt_cart_call_id = window.wcpt_cart_call_id;
    params.payload.cart_widget_permitted = cart_widget_permitted();

    // view

    $(".wcpt-cart-widget").addClass("wcpt-cart-widget--loading"); // cart widget

    // product req data used by view
    var product_request = {
      products: params.payload.products
        ? $.extend({}, params.payload.products)
        : {},
      variations: params.payload.variations
        ? $.extend({}, params.payload.variations)
        : {},
    };

    if (
      // add in variation modal request data so it may be used by the view
      typeof params.payload !== "undefined" &&
      params.payload.variation_form &&
      typeof params.external_payload !== "undefined" &&
      params.external_payload["add-to-cart"]
    ) {
      var product_id = params.external_payload["add-to-cart"],
        variation_id = params.external_payload["variation_id"]
          ? params.external_payload["variation_id"]
          : "",
        quantity = parseFloat(params.external_payload["quantity"]);

      product_request.products[product_id] = quantity;

      if (variation_id) {
        product_request.variations[product_id] = {};
        product_request.variations[product_id][variation_id] = quantity;
      }
    }

    $(".wcpt-row:visible").each(function () {
      var $row = $(this),
        $sibling_rows = wcpt_get_sibling_rows($row),
        product_id = $row.attr("data-wcpt-product-id"),
        variation_id = $row.attr("data-wcpt-variation-id"),
        $button = $(cart_button_selector, $row),
        in_cart = parseFloat($row.attr("data-wcpt-in-cart"));

      // before request, update view like - add loading badge, animate Remove el
      if (product_request.products) {
        $.each(product_request.products, function (id, qty) {
          if (id == product_id) {
            if (
              // product is a variation, and not part of the cart request
              variation_id &&
              product_request.variations &&
              product_request.variations[product_id] &&
              typeof product_request.variations[product_id][variation_id] ==
                "undefined"
            ) {
              return;
            }

            loading_badge_on_button($button);

            if (0 === qty && in_cart) {
              // removing
              $row.addClass("wcpt-removing-product");
            } else {
              // adding
              $row.addClass("wcpt-adding-product");

              var $qty = $("input.qty", $row),
                $wcpt_qty = $qty.not(".cart .qty"),
                initial = $wcpt_qty.attr("data-wcpt-initial-value"),
                min = parseFloat($wcpt_qty.attr("data-wcpt-min")),
                return_to_initial = $wcpt_qty.attr(
                  "data-wcpt-return-to-initial",
                );

              if (return_to_initial) {
                $sibling_rows.trigger("_wcpt_checkbox_change", false);

                if (initial == "min") {
                  $qty.val(min);
                } else if (initial === "0") {
                  $qty.val(0);
                } else if (initial === "empty") {
                  $qty.val("");
                }
              }

              var $wrapper = $qty.closest(".wcpt-quantity");
              if ($wrapper.length) {
                limit_qty_controller($wrapper);
              }

              // dropdown
              var $qty = $("select.wcpt-qty-select", $row),
                $first = $qty.children("option:first-child");

              $qty.val($first.attr("value"));
            }

            // total
            var $total = $(".wcpt-total", $sibling_rows),
              force_total_qty = qty;

            if (
              variation_id &&
              product_request.variations &&
              product_request.variations[product_id] &&
              product_request.variations[product_id][variation_id]
            ) {
              force_total_qty =
                product_request.variations[product_id][variation_id];
            }

            // don't allow it to be reset by qty going to 0
            if ($total.length) {
              update_row_total($sibling_rows, force_total_qty);
            }
          }
        });
      }
    });

    var data = $.extend(
      {},
      {
        wcpt_payload: params.payload,
        lang: wcpt_i18n.lang,
      },
      params.external_payload ? params.external_payload : {},
    );

    $("body").trigger("wcpt_cart_request", data);

    // use cache
    if (params.payload.use_cache && window.wcpt_cart_result_cache) {
      window.wcpt_cart_result_cache.payload.wcpt_cart_call_id =
        window.wcpt_cart_call_id;
      $("body").trigger("wcpt_cart", window.wcpt_cart_result_cache);

      // fetch fresh
    } else {
      $.post(
        wcpt_params.wc_ajax_url.replace("%%endpoint%%", "wcpt_cart"),
        data,
        function (result) {
          window.wcpt_cart_result_cache = $.extend({}, result, {
            success: true,
            notice: "",
            is_cache: true,
          });
          $("body").trigger("wcpt_cart", result);
        },
      ).always(function (result) {
        if (params.always) {
          params.always(result);
        }

        // resolve any pending requests
        if (window.wcpt_cart_pending_req_params) {
          wcpt_cart(window.wcpt_cart_pending_req_params);
          window.wcpt_cart_pending_req_params = false;
        }

        if (params.redirect) {
          if (
            // redirect after user reads error
            !result.success &&
            result.notice
          ) {
            $("body").on(
              "click touchstart",
              ".wcpt-notice-wrapper",
              function () {
                window.location = params.redirect;
              },
            );
          } else {
            // redirect immediately
            window.location = params.redirect;
          }
        }
      });
    }
  };

  $("body").on("wcpt_cart", function (e, result) {
    // do not resolve if there are pending cart calls
    if (window.wcpt_cart_pending_req_params) {
      return;
    }

    // cart widget
    if (result.payload.wcpt_cart_call_id === window.wcpt_cart_call_id) {
      // latest call resolved
      $(".wcpt-cart-widget ").removeClass("wcpt-cart-widget--loading");
    }

    // error
    if (!result.success && result.notice) {
      var $body = $("body"),
        $notice = $(
          '<div class="wcpt-notice-wrapper">' + result.notice + "</div>",
        );
      $body.append($notice);
      $body.one("click", function () {
        $notice.remove();
      });
    }

    if (result.cart_widget && cart_widget_permitted()) {
      var $body = $("body"),
        $old = $(".wcpt-cart-widget").not(".wcpt-cart-checkbox-trigger"),
        $new = $(result.cart_widget);

      if ($new.hasClass("wcpt-hide")) {
        $body.removeClass("wcpt-cart-widget-visible");
      } else {
        $body.addClass("wcpt-cart-widget-visible");
      }

      $body.append($new);
      $old.remove();
    }

    // If this cart response came from a checkbox-trigger bulk add-to-cart,
    // clear all selection state across tables (including persisted state)
    // so nothing remains checked on any page.
    if (
      result &&
      result.external_payload &&
      result.external_payload.wcpt_checkbox_bulk
    ) {
      if (typeof wcpt_util !== "undefined") {
        $(".wcpt").each(function () {
          var $container = $(this),
            table_id = wcpt_util.get_table_id($container);

          if (!table_id) {
            return;
          }

          // Use the built-in API to clear persisted cross-page state
          $(document).trigger("wcpt_clear_all_checked_for_table", [
            table_id,
            $container,
          ]);

          // Uncheck any rows currently in the DOM for this table
          $container.find(".wcpt-row").each(function () {
            $(this).trigger("_wcpt_checkbox_change", false);
          });
        });
      }

      // Hide the global floating trigger (if present)
      $(".wcpt-cart-checkbox-trigger").addClass("wcpt-hide").hide();
    }

    // added / removed
    var added = (removed = false);

    if (result.payload.products && result.in_cart) {
      $.each(result.payload.products, function (product_id, product_qty) {
        var variation_id = (variation_qty = false);

        if (
          result.payload.variations &&
          typeof result.payload.variations[product_id] !== "undefined"
        ) {
          variation_id = Object.keys(result.payload.variations[product_id])[0];
          variation_qty = Object.values(
            result.payload.variations[product_id],
          )[0];
        }

        if (product_qty === "0") {
          // req. type: "remove"
          if (
            $.isEmptyObject(result.in_cart) ||
            !result.in_cart.length ||
            !result.in_cart[product_id] ||
            (variation_id && !result.in_cart[product_id][variation_id])
          ) {
            removed = true;
          }
        } else {
          // req. type: "add"
          if (
            !$.isEmptyObject(result.in_cart) &&
            result.in_cart[product_id] &&
            (!variation_id || result.in_cart[product_id][variation_id])
          ) {
            added = true;
          }
        }
      });
    }

    if (result.payload.variation_form) {
      added = true;
    }

    var in_cart_products = []; // variations and parent variable products at same level

    if (result.in_cart) {
      $.each(result.in_cart, function (key, val) {
        // variable product
        if (typeof val === "object") {
          // related to parent variable product
          var qty = 0,
            total = 0;

          // iterate over variations
          $.each(val, function (key2, val2) {
            var _total = result.in_cart_total[key][key2];

            // insert variations as separate entries
            in_cart_products.push({
              id: key2,
              type: "variation",
              quantity: val2,
              total: _total,
            });

            // sum up variation quantities and totals (decimal fix)
            qty = (qty * 1000 + parseFloat(val2) * 1000) / 1000;
            total = (total * 1000 + parseFloat(_total) * 1000) / 1000;
          });

          // insert parent variable product
          in_cart_products.push({
            id: key,
            type: "variable",
            quantity: qty,
            total: total,
          });
        } else {
          // simple
          in_cart_products.push({
            id: key,
            type: "simple",
            quantity: val,
            total: result.in_cart_total[key],
          });
        }
      });
    }

    // view

    var $rows = $(".wcpt-row");

    $rows.each(function () {
      var $row = $(this),
        type = $row.attr("data-wcpt-type"),
        product_id = $row.attr("data-wcpt-product-id"),
        variation_id = $row.attr("data-wcpt-variation-id"),
        id = type == "variation" ? variation_id : product_id,
        cart_item = false,
        min_call_id = $row.data("wcpt-min-cart-call-id");

      if (min_call_id > result.payload.wcpt_cart_call_id) {
        return;
      }

      $.each(in_cart_products, function (key, item) {
        if (
          // variation
          (variation_id && variation_id == item.id) ||
          // regular product
          (!variation_id && product_id == item.id)
        ) {
          cart_item = item;
          return false;
        }
      });

      // wcpt initiated adding / removing process is complete
      $row.removeClass("wcpt-adding-product wcpt-removing-product");

      // update 'in cart' qty
      var cart_qty = cart_item ? cart_item.quantity : 0;
      $row.attr("data-wcpt-in-cart", cart_qty);
      $in_cart = $(".wcpt-in-cart", $row).text(cart_qty);
      $in_cart.each(function () {
        var $this = $(this),
          template = $this.attr("data-wcpt-template"),
          empty_template = $this.attr("data-wcpt-empty-template");

        if (cart_qty) {
          $this.text(template.replace("{n}", cart_qty));
        } else {
          $this.text(empty_template);
        }
      });

      // update 'in cart' total
      var cart_total = cart_item ? cart_item.total : 0;
      $(".wcpt-total", $row).attr("data-wcpt-in-cart-total", cart_total);
      update_row_total($row);

      // badge

      if (!$row.hasClass("wcpt-adding-product")) {
        $button = $(cart_button_selector, $row);
        add_count_badge_to_button(cart_qty, $button);

        if (!$button.hasClass("wcpt-out-of-stock")) {
          enable_button($button);
        }
      }

      // remove

      if (!$row.hasClass("wcpt-removing-product")) {
        var $remove = $(".wcpt-remove", $row);

        // -- enable
        if (cart_item) {
          $remove.removeClass("wcpt-disabled");

          // -- disable
        } else {
          // $remove.addClass('wcpt-disabled').removeClass('wcpt-removing');
          $remove.addClass("wcpt-disabled");

          // wc button
          $(".add_to_cart_button", $row)
            .removeClass("added")
            .next(".added_to_cart")
            .remove();
        }
      }
    });

    if (
      result.fragments &&
      !result.payload.skip_cart_triggers &&
      !result.is_cache
    ) {
      var trigger_lock = true,
        $body = $("body"),
        $button = false;

      // fake button for single add / remove
      if (
        result.payload &&
        result.payload.products &&
        Object.keys(result.payload.products).length === 1
      ) {
        $.each(result.payload.products, function (product_id, qty) {
          if (qty) {
            // added
            $button = $('<button data-product_id="' + product_id + '">');
          } else {
            // removed
            $button = $('<a href="" data-product_id="' + product_id + '">');
          }
        });
      }

      if (added || result.payload.force_refresh_cart) {
        $body.trigger("added_to_cart", [
          result.fragments,
          result.cart_hash,
          $button,
          trigger_lock,
        ]);
      }

      if (removed) {
        $body.trigger("removed_from_cart", [
          result.fragments,
          result.cart_hash,
          $button,
          trigger_lock,
        ]);
      }
    }
  });

  $("body").on(
    "added_to_cart removed_from_cart",
    function (e, fragment, cart_hash, $button, trigger_lock) {
      // Only the boolean true passed by this plugin means "I just updated the
      // cart, do not fetch it again." Other callers (WooCommerce, Bricks mini
      // cart) pass a button or an options object in this slot. Those values
      // are truthy, so a loose check skips the table refresh.
      if (trigger_lock !== true) {
        wcpt_cart({
          payload: { skip_cart_triggers: true },
        });
      }
    },
  );

  // PRO

  $("body").on("click", ".wcpt-nav-redirect-option", function (e) {
    var $this = $(this),
      $link = $this.find("a.wcpt-nav-redirect-link"),
      url = $link.attr("href");

    if (
      $(e.target).closest(".wcpt-filter-hierarchy-accordion__trigger").length
    ) {
      return;
    }

    window.location.href = url;
  });

  // table heading offset based on nav header
  $("body").on("wcpt_layout", ".wcpt", function (e, data) {
    var $this = $(this),
      $freeze_nav_sidebar = $(
        ".wcpt-navigation.wcpt-left-sidebar.wcpt-sticky:visible",
        $this,
      ),
      $freeze_nav_header = $(
        ".wcpt-navigation.wcpt-header.wcpt-sticky:visible",
        $this,
      ),
      $freeze_table_heading = $(
        ".frzTbl-fixed-heading-wrapper-outer:visible",
        $this,
      ),
      sc_attrs = $this.data("wcpt_sc_attrs"),
      device,
      offset;

    if (!sc_attrs || typeof sc_attrs !== "object") {
      sc_attrs =
        window.wcpt_util && wcpt_util.get_sc_attrs
          ? wcpt_util.get_sc_attrs($this, true) || {}
          : {};
    }

    device = get_device();
    offset = parseInt(
      sc_attrs[device + "_freeze_heading_offset"]
        ? sc_attrs[device + "_freeze_heading_offset"]
        : sc_attrs[device + "_scroll_offset"]
          ? sc_attrs[device + "_scroll_offset"]
          : 0,
    );

    $freeze_nav_sidebar.css("top", offset);

    if (device == "laptop") {
      $freeze_nav_header.css("top", offset);

      offset += parseInt($freeze_nav_header.outerHeight());

      $freeze_table_heading.css({ top: offset });
    } else {
      offset += parseInt($freeze_nav_sidebar.outerHeight());
      $freeze_nav_header.css({ top: offset });

      offset += $freeze_nav_header.outerHeight();
      $freeze_table_heading.css({ top: offset });
    }
  });

  // cart widget permission
  function cart_widget_permitted() {
    var url = window.location.href.split("?")[0],
      include_match = false,
      exclude_match = false,
      include_urls = false,
      exclude_urls = false,
      site_url = wcpt_params.site_url + "/";

    if (!wcpt_params.cart_widget_enabled_site_wide && !$(".wcpt").length) {
      return false;
    }

    if (wcpt_params.cart_widget_include_urls.trim()) {
      include_urls = wcpt_params.cart_widget_include_urls
        .trim()
        .replace(/\r\n/g, "\n")
        .split("\n");
    }

    if (wcpt_params.cart_widget_exclude_urls.trim()) {
      exclude_urls = wcpt_params.cart_widget_exclude_urls
        .trim()
        .replace(/\r\n/g, "\n")
        .split("\n");
    }

    if (include_urls.length) {
      include_match = false;
      $.each(include_urls, function (i, path) {
        path = path.trim();

        if (path.indexOf(site_url) === 0) {
          path = path.substring(site_url.length, path.length);
        }

        if (path.trim() == "/") {
          if (url === site_url) {
            include_match = true;
          }
          return;
        }

        if (path.trim() == "/*") {
          include_match = true;
          return;
        }

        path = path.replace(/(^\s*\/)|(\/\s*$)/g, ""); // ensure no slash at start or end
        if ("*" === path.substr(-1)) {
          var remove = 1;
          if ("/*" === path.substr(-2)) {
            remove = 2;
          }
          if (
            -1 !==
            url.indexOf(
              site_url + path.substring(0, path.length - remove) + "/",
            )
          ) {
            include_match = true;
          }
        } else {
          path += "/";
          if (url == site_url + path) {
            include_match = true;
          }
        }
      });

      if (!include_match) {
        return false;
      }
    }

    if (exclude_urls.length) {
      exclude_match = false;

      $.each(exclude_urls, function (i, path) {
        path = path.trim();

        if (path.indexOf(site_url) === 0) {
          path = path.substring(site_url.length, path.length);
        }

        if (path.trim() == "/") {
          if (url === site_url) {
            exclude_match = true;
          }
          return;
        }

        if (path.trim() == "/*") {
          exclude_match = true;
          return;
        }

        path = path.replace(/(^\s*\/)|(\/\s*$)/g, ""); // ensure no slash at start or end
        if ("*" === path.substr(-1)) {
          var remove = 1;
          if ("/*" === path.substr(-2)) {
            remove = 2;
          }

          if (
            -1 !==
            url.indexOf(
              site_url + path.substring(0, path.length - remove) + "/",
            )
          ) {
            exclude_match = true;
          }
        } else {
          path += "/";
          if (url == site_url + path) {
            exclude_match = true;
          }
        }
      });

      if (exclude_match) {
        return false;
      }
    }

    return true;
  }

  // cart widget close x
  $("body").on("click", ".wcpt-cart-checkbox-trigger__close", function (e) {
    e.stopPropagation();
    var $cart_widget = $(this).closest(".wcpt-cart-checkbox-trigger");

    if (typeof wcpt_util !== "undefined") {
      $(".wcpt").each(function () {
        var $container = $(this),
          table_id = wcpt_util.get_table_id($container);

        if (!table_id) {
          return;
        }

        $(document).trigger("wcpt_clear_all_checked_for_table", [
          table_id,
          $container,
        ]);

        $container.find(".wcpt-row").each(function () {
          $(this).trigger("_wcpt_checkbox_change", false);
        });
      });
    }

    wcpt_checkbox_trigger_init();
    $cart_widget.addClass("wcpt-hide").hide();
  });

  // multirange

  // -- input[type=number] change
  $("body").on(
    "input change",
    ".wcpt-range-input-min, .wcpt-range-input-max",
    function () {
      var $this = $(this),
        $container = $this.closest(".wcpt-range-options-wrapper"),
        $min = $container.find(".wcpt-range-input-min"),
        min_val = parseFloat($min.val()),
        $max = $container.find(".wcpt-range-input-max"),
        max_val = parseFloat($max.val());

      $range = $container.find(".wcpt-range-slider.original");

      if (!$range.length) {
        return;
      }

      // max step fix
      var actual_max = parseFloat($this.attr("data-wcpt-actual-max")),
        val = parseFloat($this.val());

      if (!isNaN(actual_max) && !isNaN(val) && val > actual_max) {
        $this.val(actual_max);
      }

      // handle cleared min/max inputs
      if (isNaN(min_val)) {
        min_val = parseFloat($range.attr("min"));
        $min.val(min_val);
      }

      if (isNaN(max_val)) {
        max_val = parseFloat($range.attr("max"));
        $max.val(max_val);
      }

      $range.val(min_val + "," + max_val);
    },
  );

  // -- input[type=range] change
  $("body").on("input change", ".wcpt-range-slider", function () {
    var $this = $(this),
      $container = $this.closest(".wcpt-range-options-wrapper"),
      $min = $(".wcpt-range-input-min", $container),
      $max = $(".wcpt-range-input-max", $container),
      $range_original = $container.find(".wcpt-range-slider.original"),
      $range_ghost = $container.find(".wcpt-range-slider.ghost"),
      min = parseFloat($range_original.prop("valueLow")),
      max = parseFloat($range_original.prop("valueHigh")),
      permitted_max = parseFloat($this.attr("max")),
      step = parseFloat($this.attr("step"));

    // range input max fix
    // if( max + step > permitted_max ){
    //   max = permitted_max; // sending this to input[type="number"]
    // }

    $min.val(min);
    $max.val(max);
  });

  // switch elements based on selected variation
  $("body").on(
    "select_variation",
    ".wcpt-product-type-variable",
    function (e, data) {
      var $row = get_product_rows($(this)),
        $items = $(
          ".wcpt-variation-description__item, .wcpt-variation-content",
          $row,
        );

      $items.hide();

      if ($row.data("wcpt_variation_selected")) {
        var variation_id = $row.data("wcpt_variation_id");
        $items.filter("[data-wcpt-variation-id=" + variation_id + "]").show();
      }
    },
  );

  // name your price
  $("body").on(
    "select_variation",
    ".wcpt-product-type-variable",
    function (e, data) {
      var $row = get_product_rows($(this)),
        $input = $(".wcpt-name-your-price--input", $row),
        initial_value_field = $input.attr("data-wcpt-nyp-initial-value-field"),
        input = false,
        min = false,
        max = false,
        suggested = false;

      // if price has no variable switch, always stays "$min - $max" then just replace it completely with "from $_min"
      // if it has variable switch
      // then hide it whenever selected variation has nyp

      $row.removeClass("wcpt-product-has-name-your-price");

      if ($row.data("wcpt_variation_selected")) {
        // variation selected
        var variation = $row.data("wcpt_variation");

        if (variation.is_nyp) {
          input = true;
          min = variation.minimum_price;
          max = variation.maximum_price;
          suggested = variation.suggested_price;

          $row.addClass("wcpt-product-has-name-your-price");
        }
      } else {
        // variation not selected
        input = false;
      }

      // no nyp input field
      if (!input) {
        $input.parent().addClass("wcpt-hide");
        $row
          .find("wcpt-price.wcpt-variable-switch")
          .removeClass("wcpt-hide--name-your-price");

        // found nyp input field
      } else {
        $input.parent().removeClass("wcpt-hide");

        if (min) {
          $input.attr({
            min: min,
            "data-wcpt-nyp-minimum-price": min,
          });
        } else {
          $input.attr({
            min: 0,
            "data-wcpt-nyp-minimum-price": 0,
          });
        }

        if (max) {
          $input.attr("max", max);

          $input.attr({
            max: max,
            "data-wcpt-nyp-maximum-price": max,
          });
        } else {
          $input.attr({
            max: "",
            "data-wcpt-nyp-maximum-price": "",
          });
        }

        if (initial_value_field && !$input.val()) {
          var value = variation[initial_value_field + "_price"]
            ? variation[initial_value_field + "_price"]
            : "";
          $input.val(value);
        }

        $row
          .find("wcpt-price.wcpt-variable-switch")
          .addClass("wcpt-hide--name-your-price");
      }

      if (!min) {
        $row.find(".wcpt-name-your-price--minimum").addClass("wcpt-hide");
      } else {
        $row.find(".wcpt-name-your-price--minimum").removeClass("wcpt-hide");
        $row.find(".wcpt-name-your-price--minimum .wcpt-amount").text(min);
      }

      if (!max) {
        $row.find(".wcpt-name-your-price--maximum").addClass("wcpt-hide");
      } else {
        $row.find(".wcpt-name-your-price--maximum").removeClass("wcpt-hide");
        $row.find(".wcpt-name-your-price--maximum .wcpt-amount").text(max);
      }

      if (!suggested) {
        $row.find(".wcpt-name-your-price--suggested").addClass("wcpt-hide");
      } else {
        $row.find(".wcpt-name-your-price--suggested").removeClass("wcpt-hide");
        $row
          .find(".wcpt-name-your-price--suggested .wcpt-amount")
          .text(suggested);
      }

      $input.change();
    },
  );

  // -- checkbox
  $("body").on("wcpt_checkbox_change", ".wcpt-row", function (e, checked) {
    var $this = $(this),
      $rows = wcpt_get_sibling_rows($this.closest(".wcpt-row")),
      $nyp = get_nyp_input_element($rows);

    if (checked) {
      nyp_validate($nyp);
    } else if (!$nyp.val()) {
      nyp_hide_error($nyp);
    }
  });

  // -- validate
  function nyp_validate($nyp) {
    var $nyp_wrapper = $nyp.parent(),
      nyp_val = $nyp.val(),
      nyp_min = $nyp.attr("data-wcpt-nyp-minimum-price"),
      nyp_max = $nyp.attr("data-wcpt-nyp-maximum-price"),
      message_template = "",
      $error = "",
      $row = $nyp.closest(".wcpt-row"),
      checked = $row.data("wcpt_checked");

    if (
      (nyp_val && nyp_min && parseFloat(nyp_val) < parseFloat(nyp_min)) ||
      (checked && !nyp_val && nyp_min)
    ) {
      $nyp_wrapper.addClass(
        "wcpt-name-your-price-wrapper--input-error wcpt-name-your-price-wrapper--input-error--min-price",
      );

      $error = $(
        ".wcpt-name-your-price-input-error-message--min-price",
        $nyp_wrapper,
      );
      message_template = $error.attr("data-wcpt-error-message-template");
      $error.text(
        message_template.replace("[min]", format_price_figure(nyp_min)),
      );
    } else if (
      nyp_val &&
      nyp_max &&
      parseFloat(nyp_val) > parseFloat(nyp_max)
    ) {
      $nyp_wrapper.addClass(
        "wcpt-name-your-price-wrapper--input-error wcpt-name-your-price-wrapper--input-error--max-price",
      );

      $error = $(
        ".wcpt-name-your-price-input-error-message--max-price",
        $nyp_wrapper,
      );
      message_template = $error.attr("data-wcpt-error-message-template");
      $error.text(
        message_template.replace("[max]", format_price_figure(nyp_max)),
      );
    } else {
      $nyp_wrapper.removeClass(
        "wcpt-name-your-price-wrapper--input-error wcpt-name-your-price-wrapper--input-error--min-price wcpt-name-your-price-wrapper--input-error--max-price",
      );
    }
  }

  // -- hide validation errors
  function nyp_hide_error($nyp) {
    $nyp
      .parent()
      .removeClass(
        "wcpt-name-your-price-wrapper--input-error wcpt-name-your-price-wrapper--input-error--min-price wcpt-name-your-price-wrapper--input-error--max-price",
      );
  }

  // trigger nav feedback from range slider and min max
  $("body").on("change", ".wcpt-range-options-wrapper input", function () {
    var $this = $(this),
      $filter = $this.closest(".wcpt-filter");

    $filter.find("input[type=radio]").prop("checked", false);
    nav_filter_feedback($this.closest(".wcpt-navigation"));
  });

  // refresh / block table
  // -- lock
  $("body").on("wcpt_cart_request", function (e, data) {
    if (
      data.wcpt_payload.skip_cart_triggers ||
      data.wcpt_payload.use_cache ||
      data.is_cache
    ) {
      return;
    }

    $(".wcpt").each(function () {
      var $container = $(this),
        sc_attrs = JSON.parse($container.attr("data-wcpt-sc-attrs"));

      if (sc_attrs.refresh_table) {
        $container.addClass("wcpt-loading wcpt-refreshing");
      } else if (sc_attrs.block_table) {
        $container.addClass("wcpt-loading");
      }
    });
  });
  // -- refresh
  $("body").on("wcpt_cart", function (e, result) {
    if (
      result.payload.skip_cart_triggers ||
      result.payload.use_cache ||
      result.is_cache
    ) {
      return;
    }

    $(".wcpt").each(function () {
      var $container = $(this),
        sc_attrs = JSON.parse($container.attr("data-wcpt-sc-attrs")),
        table_id = $container.attr("data-wcpt-table-id");

      if (sc_attrs.refresh_table) {
        $.each(window.wcpt_cache.data, function (key, val) {
          if (
            key.indexOf("?" + table_id + "_") !== -1 ||
            key.indexOf("&" + table_id + "_") !== -1
          ) {
            delete window.wcpt_cache.data[key];
          }
        });

        attempt_ajax($container, "", true, "refresh_table");
      } else if (sc_attrs.block_table) {
        $container.removeClass("wcpt-loading");
      }
    });
  });

  // switching variation should update Button element's product link
  $("body").on(
    "select_variation",
    ".wcpt-product-type-variable",
    function (e, data) {
      var $row = get_product_rows($(this)),
        $link_button = $(
          ".wcpt-button[data-wcpt-link-code='product_link']",
          $row,
        );

      if ($link_button.length) {
        var original_link = $link_button.attr("data-wcpt-product-link"),
          new_link = "";

        if (!original_link) {
          original_link = $link_button.attr("href");
          $link_button.attr("data-wcpt-product-link", original_link);
        }

        if (data.variation_id) {
          new_link = original_link + "?";
          $.each(data.attributes, function (key, value) {
            new_link = new_link + key + "=" + value + "&";
          });
          new_link = new_link + "variation_id=" + data.variation_id;
          $link_button.attr("href", new_link);
        } else {
          $link_button.attr("href", original_link);
        }
      }
    },
  );

  // berocket
  $(document).on("berocket_ajax_filtering_end", function (e) {
    $(".wcpt").each(function () {
      after_every_load($(this));
    });
  });

  // waveplayer

  // -- holds the detached waveplayer instances
  window.$wcpt_waveplayer_preserve = $();

  //-- avoid losing functionality on cloned players during freeze table
  $("body").on("wcpt_layout", ".wcpt", function () {
    var $this = $(this);

    if (typeof WavePlayer !== "undefined") {
      WavePlayer.loadInstances();

      if (!$wcpt_waveplayer_preserve.length) {
        return;
      }

      var $replace = get_matching_waveplayer_elm($this);

      if ($replace.length) {
        $replace.replaceWith($wcpt_waveplayer_preserve);
        $wcpt_waveplayer_preserve
          .find(".wvpl-waveform canvas")
          .each(function () {
            var $this = $(this);
            $this.width($this.attr("data-wcpt-last-width"));
            $this.height($this.attr("data-wcpt-last-height"));
          });

        waveplayer_active_ui_feedback.call($wcpt_waveplayer_preserve.get(0));

        $wcpt_waveplayer_preserve = $();

        WavePlayer.redrawAllInstances();
      }
    }
  });

  // -- check for and return waveplayer element in container that needs to be replaced
  function get_matching_waveplayer_elm($container) {
    if (WavePlayer.persistentTrack && WavePlayer.instances.length) {
      var instance = false,
        track_index = false;

      $.each(WavePlayer.instances, function (_instance_index, _instance) {
        var $_instances = $(_instance.node);
        if (
          $_instances.is(":visible") &&
          $_instances.parent().hasClass("wcpt-waveplayer-container")
        ) {
          var $row = $_instances.closest(".wcpt-row");

          if ($row.length) {
            $.each(_instance.tracks, function (_track_index, _track) {
              if (
                _track.file === WavePlayer.persistentTrack.file &&
                _track.product_id === WavePlayer.persistentTrack.product_id
              ) {
                instance = _instance;
                track_index = _track_index;
              }
            });
          }
        }
      });

      if (instance) {
        return $(instance.node).parent(".wcpt-waveplayer-container");
      }
    }

    return $();
  }

  // -- add to cart
  $("body").on("added_to_cart", function (e, fragment, cart_hash, $button) {
    if (typeof WavePlayer === "undefined" || !$button) {
      return;
    }

    var product_id = $button.attr("data-product_id");
    if (typeof WavePlayer.updateTrackCartStatus !== "undefined") {
      WavePlayer.updateTrackCartStatus(product_id, "add");
    }

    $(".wvpl-cart[data-product_id=" + product_id + "]")
      .attr("title", WavePlayer.__("Add to cart", "waveplayer"))
      .attr("data-event", "goToCart")
      .attr("data-callback", "goToCart")
      .removeClass("wvpl-add_to_cart")
      .addClass("wvpl-in_cart")
      .removeClass("wvpl-spin");
  });

  // -- row color
  $("body").on(
    "click",
    ".wcpt-row .wcpt-waveplayer-container",
    waveplayer_active_ui_feedback,
  );

  // -- active feedback
  function waveplayer_active_ui_feedback() {
    var $this = $(this),
      active_row_background_color = $this.attr(
        "data-wcpt-waveplayer-active-row-background-color",
      ),
      active_row_outline_color = $this.attr(
        "data-wcpt-waveplayer-active-row-outline-color",
      )
        ? $this.attr("data-wcpt-waveplayer-active-row-outline-color")
        : "#4198de",
      active_row_outline_width = $this.attr(
        "data-wcpt-waveplayer-active-row-outline-width",
      )
        ? parseFloat(
            $this.attr("data-wcpt-waveplayer-active-row-outline-width"),
          ) + "px"
        : "1px",
      $rows = wcpt_get_sibling_rows($this.closest(".wcpt-row"));

    $rows.addClass("wcpt-waveplayer-active").css({
      background: active_row_background_color
        ? active_row_background_color
        : "",
      outline: active_row_outline_width + " solid " + active_row_outline_color,
    });

    $(".wcpt-row").not($rows).removeClass("wcpt-waveplayer-active").css({
      background: "",
      outline: "",
    });
  }

  // 3rd party tab and accordion compatibility

  // -- elementor accordion, tab & toggle
  $("body").on("click", ".elementor-tab-title", function () {
    var $this = $(this),
      $container = $this.closest(".elementor-widget-container"),
      $wcpt = $container.find(".wcpt");

    $wcpt.trigger("wcpt_layout", { source: "elementor__tab" });
  });

  // -- divi
  // -- -- tab
  $("ul.et_pb_tabs_controls > li").on("click", function () {
    var $this = $(this),
      index = $this.index(),
      $controls = $this.closest(".et_pb_tabs_controls"),
      $tabs = $controls.siblings(".et_pb_all_tabs"),
      $container = $tabs.children().eq(index),
      $wcpt = $container.find(".wcpt");

    setTimeout(function () {
      $wcpt.trigger("wcpt_layout", { source: "divi__tab" });
    }, 700);
  });
  // -- -- accordion
  $(".et_pb_toggle_title").on("click", function () {
    var $this = $(this),
      $content = $this.next(".et_pb_toggle_content"),
      $wcpt = $content.find(".wcpt");

    setTimeout(function () {
      $wcpt.trigger("wcpt_layout", { source: "divi__tab" });
    }, 700);
  });

  // -- beaver builder
  $("body").on("click", ".fl-accordion-button, .fl-tabs-label", function () {
    var $this = $(this),
      $container = $this.closest(".fl-accordion-item, .fl-tabs-panel"),
      $wcpt = $container.find(".wcpt");

    $wcpt.trigger("wcpt_layout", { source: "beaver_builder__tab" });
  });

  // -- shortcode ultimate
  // -- -- tab
  $("body").on("click", ".su-tabs-nav span", function () {
    var $this = $(this),
      index = $this.index(),
      $nav = $this.closest(".su-tabs-nav"),
      $panes = $nav.siblings(".su-tabs-panes"),
      $container = $panes.children().eq(index),
      $wcpt = $container.find(".wcpt");

    $wcpt.trigger("wcpt_layout", { source: "shortcode_ultimate__tab" });
  });
  // -- -- accordion
  $("body").on("click", ".su-spoiler-title", function () {
    var $this = $(this),
      $container = $this.closest(".su-spoiler"),
      $wcpt = $container.find(".wcpt");

    $wcpt.trigger("wcpt_layout", {
      source: "shortcode_ultimate__accordion",
    });
  });

  // -- wp bakery visual composer
  // -- -- tab
  $("body").on("click", ".vce-classic-tabs-tab", function () {
    var $this = $(this),
      index = $this.index(),
      $nav = $this.closest(".vce-classic-tabs-container"),
      $panes = $nav.siblings(".vce-classic-tabs-panels-container"),
      $container = $panes
        .children(".vce-classic-tabs-panels")
        .children()
        .eq(index),
      $wcpt = $container.find(".wcpt");

    setTimeout(function () {
      $wcpt.trigger("wcpt_layout", { source: "visual_composer__tab" });
    }, 1);
  });
  // -- -- accordion (1)
  $("body").on("click", ".vce-classic-accordion-panel-heading", function () {
    var $this = $(this),
      $container = $this.closest(".vce-classic-accordion-panel"),
      $wcpt = $container.find(".wcpt");
    setTimeout(function () {
      $wcpt.trigger("wcpt_layout", {
        source: "visual_composer__accordion",
      });
    }, 1);
  });
  // -- -- accordion (2)
  $("body").on("click", ".vc_tta-panel-heading", function () {
    var $this = $(this),
      $container = $this.closest(".vc_tta-panel"),
      $wcpt = $container.find(".wcpt");
    setTimeout(function () {
      $wcpt.trigger("wcpt_layout", {
        source: "visual_composer__accordion",
      });
    }, 1);
  });

  // -- responsive accordion and collapse
  $("body").on("click", ".wpsm_panel-heading", function () {
    var $this = $(this),
      $container = $this.closest(".wpsm_panel"),
      $content = $container.find(".wpsm_panel-collapse");

    $(".wcpt", $content).trigger("wcpt_layout", {
      source: "rac__accordion",
    });
  });

  // -- king composer
  $("body").on("click", ".kc_accordion_header", function () {
    var $this = $(this),
      $container = $this.closest(".kc_accordion_section"),
      $content = $container.find(".kc_accordion_content");

    $(".wcpt", $content).trigger("wcpt_layout", {
      source: "king_composer__accordion",
    });
  });

  // -- helpie faq
  $("body").on("mouseup touchend", ".accordion__header", function () {
    var $this = $(this),
      $container = $this.closest(".accordion__item"),
      $content = $container.find(".accordion__body");

    clearTimeout(window.wcpt_helpie_timeout);
    window.wcpt_helpie_timeout = setTimeout(function () {
      $(".wcpt:visible", $content).trigger("wcpt_layout", {
        source: "helpie_faq__accordion",
      });
    }, 200);
  });

  // -- tabs (wpshopmart)
  $("body").on("click", ".wpsm_nav li", function () {
    var $this = $(this),
      index = $this.index(),
      $nav = $this.closest(".wpsm_nav"),
      $panes = $nav.siblings(".tab-content"),
      $container = $panes.children().eq(index),
      $wcpt = $container.find(".wcpt");

    $wcpt.trigger("wcpt_layout", { source: "tabs_wpshopmart__tab" });
  });

  // -- tabby responsive tabs
  $("body").on("click", ".tabtitle", function () {
    var $this = $(this),
      $panel = $this.siblings(".tabcontent");

    $(".wcpt", $panel).trigger("wcpt_layout", { source: "tabby_tab" });
  });

  $("body").on("click", ".responsive-tabs__list__item", function () {
    var $this = $(this),
      index = $this.index(),
      $container = $this.closest(".responsive-tabs"),
      $panel = $(".tabcontent", $container).eq(index);

    $(".wcpt", $panel).trigger("wcpt_layout", { source: "tabby_tab" });
  });

  // -- kadence blocks
  $("body").on("click", ".kt-title-item", function () {
    var $this = $(this),
      $tab_container = $this.closest(".kt-tabs-wrap");

    setTimeout(function () {
      $tab_container.find(".wcpt:visible").trigger("wcpt_layout");
    }, 100);
  });

  // sonaar
  // -- audio player play / pause
  $("body").on("click", ".wcpt-player--sonaar", function () {
    var $this = $(this),
      playlist_id = $this.attr("data-wcpt-sonaar-playlist-id");

    if (typeof IRON == "undefined" || !playlist_id) {
      return;
    }

    $(".wcpt-player--sonaar").not($this).removeClass("wcpt-player--playing");

    // pause
    if (
      IRON.sonaar.player.isPlaying &&
      IRON.sonaar.player.playlistID == playlist_id
    ) {
      IRON.sonaar.player.pause();
      $this.removeClass("wcpt-player--playing wcpt-media-loaded");
    } else {
      $this.addClass("wcpt-player--playing wcpt-media-loaded");

      IRON.sonaar.player.setPlayer({
        id: playlist_id,
        autoplay: true,
        soundwave: true,
      });
    }
  });

  // -- auto set play / pause status after every load
  function sonaar_player_auto_status() {
    if (typeof IRON == "undefined") {
      return;
    }

    var playlist_id = IRON.sonaar.player.playlistID;

    if (playlist_id) {
      $(
        '.wcpt-player--sonaar[data-wcpt-sonaar-playlist-id="' +
          playlist_id +
          '"]',
      ).addClass("wcpt-player--playing wcpt-media-loaded");
    }
  }

  // TI Wishlist integration

  if (typeof wcpt_ti_wishlist_ids !== "undefined") {
    // update counter widget
    setTimeout(function () {
      $(".wishlist_products_counter_number").text(wcpt_ti_wishlist_ids.length);
      if (wcpt_ti_wishlist_ids.length) {
        $(".wishlist_products_counter").addClass(
          "wishlist-counter-with-products",
        );
      } else {
        $(".wishlist_products_counter").removeClass(
          "wishlist-counter-with-products",
        );
      }
    }, 100);

    // wishlist button
    $("body").on("click", ".wcpt-wishlist", function (e) {
      var $this = $(this),
        $row = $this.closest(".wcpt-row"),
        $wcpt = $this.closest(".wcpt"),
        product_type = $row.attr("data-wcpt-type"),
        product_id = $row.attr("data-wcpt-product-id"),
        variation_id = $row.attr("data-wcpt-variation-id")
          ? $row.attr("data-wcpt-variation-id")
          : $row.data("wcpt_variation_id")
            ? $row.data("wcpt_variation_id")
            : false,
        variable_permitted = $this.attr("data-wcpt-variable-permitted");

      // variable product must have variation selected
      if (product_type == "variable" && !variable_permitted && !variation_id) {
        alert("Please select some options first");
        return;
      }

      var list_id = variation_id ? variation_id : product_id;

      $this.addClass("wcpt-loading");

      var data = {
        tinv_wishlist_id: false,
        tinv_wishlist_name: false,
        product_type: $row.attr("data-wcpt-type"),
        product_id: $row.attr("data-wcpt-product-id"),
        product_variation: variation_id,
        redirect: false,
      };

      if (variation_id) {
        var attributes =
          data.product_type === "variable"
            ? $row.data("wcpt_attributes")
            : JSON.parse($row.attr("data-wcpt-variation-attributes"));

        $.extend(data, {
          form: $.extend(
            {
              quantity: 1,
              product_id: product_id,
              variation_id: variation_id,
            },
            attributes,
          ),
        });
      }

      // add
      if (-1 === wcpt_ti_wishlist_ids.indexOf(list_id)) {
        $.ajax({
          url: wcpt_params.ajax_url,
          method: "POST",
          beforeSend: function () {
            // variation added from variable product, refresh page to show it
            if (
              product_type === "variable" &&
              $wcpt.data("wcpt_sc_attrs").ti_wishlist
            ) {
              $wcpt.addClass("wcpt-loading");
            }
          },
          data: $.extend({}, { product_action: "addto" }, data),
        }).done(function (response) {
          // variation added from variable product, refresh page to show it
          if (
            product_type === "variable" &&
            $wcpt.data("wcpt_sc_attrs").ti_wishlist
          ) {
            window.location.reload();
          }

          wcpt_ti_wishlist_update_row_view($row);

          wcpt_ti_wishlist_growler({
            name: $this.attr("data-wcpt-product-name"),
            view_wishlist_label: $this.attr("data-wcpt-view-wishlist-label"),
            item_added_label: $this.attr("data-wcpt-item-added-label"),
            icon: $this.attr("data-wcpt-icon"),
            url: $this.attr("data-wcpt-custom-url"),
            duration_seconds: $this.attr("data-wcpt-duration-seconds"),
          });

          // update counter widget
          if (response && typeof response.wishlists_data !== "undefined") {
            $(".wishlist_products_counter_number").text(
              response.wishlists_data.counter,
            );
            if (response.wishlists_data.counter) {
              $(".wishlist_products_counter").addClass(
                "wishlist-counter-with-products",
              );
            } else {
              $(".wishlist_products_counter").removeClass(
                "wishlist-counter-with-products",
              );
            }
          }
        });

        // add to maintained list as well
        wcpt_ti_wishlist_ids.push(list_id);

        // update UI
        $this.addClass("wcpt-active");

        // remove
      } else {
        $.ajax({
          url: wcpt_params.ajax_url,
          method: "POST",
          data: $.extend({}, { product_action: "remove" }, data),
        }).done(function (response) {
          // update counter widget
          if (response && typeof response.wishlists_data !== "undefined") {
            $(".wishlist_products_counter_number").text(
              response.wishlists_data.counter,
            );
            if (response.wishlists_data.counter) {
              $(".wishlist_products_counter").addClass(
                "wishlist-counter-with-products",
              );
            } else {
              $(".wishlist_products_counter").removeClass(
                "wishlist-counter-with-products",
              );
            }
          }
        });

        // remove from maintained list as well
        var index = wcpt_ti_wishlist_ids.indexOf(list_id);
        if (index > -1) {
          wcpt_ti_wishlist_ids.splice(index, 1);
        }

        wcpt_ti_wishlist_update_row_view($row);

        // update UI
        // $this.removeClass('wcpt-active');

        // remove product row from wishlist table
        if ($wcpt.data("wcpt_sc_attrs").ti_wishlist) {
          var $remove_row = $row;

          // don't remove variable product if it was being used to remove a variation only
          if (variation_id) {
            $remove_row = $wcpt.find(
              '.wcpt-product-type-variation[data-wcpt-variation-id="' +
                variation_id +
                '"]',
            );
          }

          $remove_row.addClass("wcpt-wishlist-removing-row");
          setTimeout(function () {
            $remove_row.remove();
          }, 500);
        }
      }
    });

    function wcpt_ti_wishlist_growler(data) {
      var template = $("#wcpt-ti-wishlist-growler-template").html(),
        $growler = $(template.replace("{n}", '"' + data.name + '"')),
        reveal_class = "wcpt-ti-wishlist-growler--revealed",
        duration_ms = data.duration_seconds * 1000;

      $growler.attr("data-wcpt-icon", data.icon);
      $(".wcpt-ti-wishlist-growler").remove(); // remove previous

      if (data.item_added_label) {
        $(".wcpt-ti-wishlist-growler__label--item-added", $growler).text(
          data.item_added_label.replace("{n}", '"' + data.name + '"'),
        );
      }

      if (data.view_wishlist_label) {
        $(".wcpt-ti-wishlist-growler__label--view-wishlist", $growler).text(
          data.view_wishlist_label.replace("{n}", '"' + data.name + '"'),
        );
      }

      if (data.url) {
        $growler.attr("href", data.url);
      } else if (wcpt_ti_wishlist_url) {
        $growler.attr("href", wcpt_ti_wishlist_url);
      }

      $("body").append($growler);

      setTimeout(function () {
        $growler.addClass(reveal_class);
      }, 100);

      setTimeout(function () {
        $growler.removeClass(reveal_class);
      }, duration_ms);

      setTimeout(function () {
        $growler.remove();
      }, duration_ms + 500);
    }

    $("body").on("wcpt_after_every_load", ".wcpt", function () {
      var $this__container = $(this),
        $visible_rows = wcpt_util
          .get_uninit_rows($this__container)
          .filter(":visible");

      // variable products in wishlist were definitely added without variation selected
      if (wcpt_util.get_sc_attrs($this__container).ti_wishlist) {
        $visible_rows
          .filter(".wcpt-product-type-variable")
          .trigger("select_variation", {
            variation_id: false,
            complete_match: false,
            attributes: false,
            variation: false,
            variation_found: false,
            variation_selected: false,
            variation_available: false,
          });
      }

      $visible_rows.each(function () {
        var $this__container = $(this);
        wcpt_ti_wishlist_update_row_view($this__container);
      });
    });

    $("body").on("select_variation", ".wcpt-row", function () {
      var $this = $(this);
      wcpt_ti_wishlist_update_row_view($this);
    });

    function wcpt_ti_wishlist_update_row_view($row) {
      var product_type = $row.attr("data-wcpt-type"),
        product_id = $row.attr("data-wcpt-product-id"),
        variation_id = $row.data("wcpt_variation_id")
          ? $row.data("wcpt_variation_id")
          : $row.attr("data-wcpt-variation-id")
            ? $row.attr("data-wcpt-variation-id")
            : false,
        $buttons = $(".wcpt-wishlist", wcpt_get_sibling_rows($row)),
        variable_permitted = $buttons.attr("data-wcpt-variable-permitted");

      if (product_type === "variable" && !variable_permitted && !variation_id) {
        $buttons.removeClass("wcpt-active").addClass("wcpt-disabled");

        return;
      }

      $buttons.removeClass("wcpt-disabled wcpt-loading");

      var list_id = variation_id ? variation_id : product_id;

      if (-1 === wcpt_ti_wishlist_ids.indexOf(list_id + "")) {
        $buttons.removeClass("wcpt-active");
      } else {
        $buttons.addClass("wcpt-active");
      }
    }
  }

  // WooCommerce Wholesale Prices

  function wcpt_discount_table_fill($wrap, rows) {
    var columns = ($wrap.attr("data-wcpt-discount-columns") || "")
        .split(",")
        .filter(Boolean),
      show_headings = $wrap.attr("data-wcpt-discount-headings") === "1",
      labels = $wrap.data("wcptDiscountLabels") || {},
      $grid = $("<div>", {
        class: "wcpt-discount-table__grid",
        style: "--wcpt-discount-columns:" + columns.length,
      });

    $wrap.children("table, .wcpt-discount-table__grid").remove();

    if (!rows || !rows.length || !columns.length) {
      return;
    }

    if (show_headings) {
      columns.forEach(function (column) {
        $grid.append(
          $("<div>", {
            class:
              "wcpt-discount-table__cell wcpt-discount-table__cell--heading",
            text: labels[column] || column,
          }),
        );
      });
    }

    rows.forEach(function (row) {
      columns.forEach(function (column) {
        $grid.append(
          $("<div>", { class: "wcpt-discount-table__cell" }).html(
            row[column] || "",
          ),
        );
      });
    });

    $wrap.append($grid);
  }

  // -- select_variation handler to switch vals in wcpt_wholesale
  $("body").on("select_variation", ".wcpt-row", function () {
    var $this = $(this),
      variation = $this.data("wcpt_variation"),
      $wholesale_shortcode = $(".wcpt-wholesale", $this);

    $wholesale_shortcode.each(function () {
      var $this = $(this);

      // set the view: default or variation
      $this.removeClass(
        "wcpt-wholesale--variation-view-enabled wcpt-wholesale--default-view-enabled",
      );

      if (variation) {
        $this.addClass("wcpt-wholesale--variation-view-enabled");
      } else {
        $this.addClass("wcpt-wholesale--default-view-enabled");
      }

      if ($this.hasClass("wcpt-discount-table")) {
        var discount_rows =
          variation && variation.wcpt_discount_rows
            ? variation.wcpt_discount_rows
            : $this.data("wcptDiscountRows") || [];
        wcpt_discount_table_fill($this, discount_rows);
      }

      // wholesale table
      if ($this.hasClass("wcpt-wholesale--wholesale-table")) {
        var variation_html = "-";

        if (variation && variation.wholesale_price) {
          var table_html_match =
            variation.price_html.match(/(<table.+table)>/s);
          if (table_html_match) {
            variation_html = table_html_match[0];
          }
        }

        $this.html(variation_html);
      }

      // wholesale price
      if ($this.hasClass("wcpt-wholesale--wholesale-price")) {
        var variation_text = "-";

        if (variation) {
          var wholesale_price = "";
          if (variation.wholesale_price) {
            wholesale_price = variation.wholesale_price;
          }
          variation_text = format_price(wholesale_price);
        }

        $(".wcpt-wholesale__variation-view", $this).text(variation_text);
      }

      // original price
      if ($this.hasClass("wcpt-wholesale--original-price")) {
        var variation_text = "-";

        if (variation) {
          var original_price = "";
          if (variation.wholesale_price) {
            original_price = variation.original_display_price; // cannot use display_price here because it is set to wholesale_price by WCPT
          } else {
            original_price = variation.display_price;
          }
          variation_text = format_price(original_price);
        }

        $(".wcpt-wholesale__variation-view", $this).text(variation_text);
      }

      // wholesale label
      if ($this.hasClass("wcpt-wholesale--wholesale-label")) {
        $this.removeClass(
          "wcpt-wholesale--variation-is-on-wholesale-view-enabled wcpt-wholesale--variation-is-not-on-wholesale-view-enabled",
        );
        if (variation) {
          if (variation.wholesale_price) {
            $this.addClass(
              "wcpt-wholesale--variation-is-on-wholesale-view-enabled",
            );
          } else {
            $this.addClass(
              "wcpt-wholesale--variation-is-not-on-wholesale-view-enabled",
            );
          }
        }
      }
    });
  });

  // Variation Swatches
  $("body").on(
    "change",
    ".wcpt-row .variations_form .variation_id",
    function () {
      var $this = $(this),
        $form = $this.closest(".variations_form");

      if ($form.hasClass("wvs-loaded")) {
        get_select_variation_from_cart_form($form);
      }
    },
  );

  // init tables
  var $wcpt = $(".wcpt").filter(function () {
    return wcpt_is_real_container($(this));
  });
  if ($wcpt.length) {
    $wcpt.each(function () {
      after_every_load($(this));
    });
  }

  // lazy load
  lazy_load_start();

  // init cart widget
  var cart_init_required = false;

  if (
    document.cookie.indexOf("woocommerce_items_in_cart") !== -1 ||
    (typeof wcpt_cart_result_cache !== "undefined" &&
      wcpt_cart_result_cache.cart_quantity)
  ) {
    cart_init_required = true;
  }

  if (cart_init_required) {
    wcpt_cart({
      payload: { skip_cart_triggers: true },
    });
  }

  $(window).on("pageshow", function (e) {
    // trigger cart events
    if (e.originalEvent.persisted) {
      wcpt_cart({
        payload: { skip_cart_triggers: true },
      });
    }

    // reset select variation to default
    $(".wcpt-select-variation-dropdown").each(function () {
      var $this = $(this),
        $row = $this.closest(".wcpt-row"),
        variation_id = $row.data("wcpt_variation_id");

      if (variation_id) {
        $this.val(variation_id);
      } else {
        $this.val("");
      }
    });
  });
});

// module: child row
(function ($) {
  /**
   * Accordion mode variable. Set to true to allow only one child row open at a time.
   */
  var accordion_mode = true; // set this variable as needed
  var child_row_instance_counter = 0;

  function getChildRowContainerSelector($container) {
    var instanceId = $container.attr("data-wcpt-child-row-instance-id");

    if (!instanceId) {
      child_row_instance_counter += 1;
      instanceId = "wcpt-child-row-" + child_row_instance_counter;
      $container.attr("data-wcpt-child-row-instance-id", instanceId);
    }

    return '.wcpt[data-wcpt-child-row-instance-id="' + instanceId + '"]';
  }

  /**
   * Register event handlers for child row logic
   */
  $("body")
    // Re-evaluate disabled toggles when viewport/device changes.
    .on("wcpt_layout", ".wcpt", function () {
      updateChildRowToggleDisabledState($(this));
    })
    // Initialize all child row DOM logic after table load
    .on("wcpt_after_every_load", ".wcpt", initChildRows)
    // Each child row: register parent/child data binding and set background
    .on("wcpt_init_child_row", ".wcpt-child-row", registerParentChild)
    .on("wcpt_init_child_row", ".wcpt-child-row", setChildRowBg)
    // Click: toggle child rows by explicit control
    .on("click", ".wcpt-child-row-toggle", toggleChildRow)
    // Click: anywhere in designated rows, except on interactive elements
    .on("click", ".wcpt-has-child-row--click-anywhere", toggleChildRowAnywhere)
    // Hover state handlers (parent/child highlighting)
    .on("mouseenter", ".wcpt-has-child-row", parentRowMouseenter)
    .on("mouseleave", ".wcpt-has-child-row", parentRowMouseleave)
    .on("mouseenter", ".wcpt-child-row", childRowMouseenter)
    .on("mouseleave", ".wcpt-child-row", childRowMouseleave);

  // In pages with multiple tables, some instances can be rendered before this
  // module attaches wcpt_after_every_load listeners. Initialize existing tables.
  $(function () {
    $(".wcpt").each(function () {
      initChildRows.call(this);
    });
  });

  /**
   * Init all child rows in the current .wcpt table,
   * triggers event to register proper properties
   */
  function initChildRows() {
    var $container = $(this);

    ensureParentChildBindings($container);

    $(".wcpt-child-row:not(.wcpt-child-row--init)", $container)
      .not(".wcpt-fast-store .wcpt-child-row")
      .each(function () {
        var $row = $(this);
        $row.trigger("wcpt_init_child_row").addClass("wcpt-child-row--init");
      });

    updateChildRowToggleDisabledState($container);
  }

  function getChildRowViewportDevice($container) {
    var device = "laptop";
    var $scroll_outer = $container
      .find(".wcpt-table-scroll-wrapper-outer")
      .first();

    if ($scroll_outer.length) {
      if ($scroll_outer.hasClass("wcpt-device-phone")) {
        device = "phone";
      } else if ($scroll_outer.hasClass("wcpt-device-tablet")) {
        device = "tablet";
      }
    } else if (window.wcpt_params && wcpt_params.breakpoints) {
      var width = $(window).width();

      if (width <= wcpt_params.breakpoints.phone) {
        device = "phone";
      } else if (width <= wcpt_params.breakpoints.tablet) {
        device = "tablet";
      }
    }

    return device;
  }

  function getChildRowOriginalTable($container) {
    return $container.find(".wcpt-table:visible").not(".frzTbl-clone-table");
  }

  function childRowElementIsConfiguredForDevice($element, device) {
    var style = $element.attr("style") || "";

    return style.indexOf("--wcpt-child-row-column-order-" + device) !== -1;
  }

  function childRowElementIsHiddenByEmptyColumns($element, $table) {
    if ($element.hasClass("wcpt-hide")) {
      return true;
    }

    var colIndex = $element.attr("data-wcpt-column-index");

    if (typeof colIndex === "undefined") {
      var match = ($element.attr("class") || "").match(
        /wcpt-child-row__element--column-(\d+)/,
      );
      colIndex = match ? match[1] : null;
    }

    if (colIndex === null) {
      return false;
    }

    var $cells = $table.find(
      '.wcpt-cell[data-wcpt-column-index="' + colIndex + '"]',
    );

    return (
      $cells.length > 0 && $cells.filter(".wcpt-hide").length === $cells.length
    );
  }

  function updateChildRowToggleDisabledState($container) {
    var sc_attrs =
      typeof wcpt_util !== "undefined"
        ? wcpt_util.get_sc_attrs($container)
        : {};

    var $toggles = $container
      .find("td.wcpt-child-row-toggle")
      .not(".wcpt-fast-store td.wcpt-child-row-toggle");

    if (!sc_attrs.hide_empty_columns) {
      $toggles.removeClass("wcpt-child-row-toggle--disabled");
      return;
    }

    var device = getChildRowViewportDevice($container);
    var $table = getChildRowOriginalTable($container);

    $toggles.each(function () {
      var $toggle = $(this);
      var $row = $toggle.closest(".wcpt-row");
      var $childRow = $row.data("wcpt_child_row");
      var shouldDisable = false;
      var hasConfiguredForDevice = false;

      if (
        (!$childRow || !$childRow.length) &&
        $row.next().hasClass("wcpt-child-row")
      ) {
        $childRow = $row.next();
        $row.data("wcpt_child_row", $childRow);
        $childRow.data("wcpt_parent_row", $row);
      }

      if ($childRow && $childRow.length) {
        shouldDisable = true;
        var $elements = $childRow.find(".wcpt-child-row__element");

        $elements.each(function () {
          if (!childRowElementIsConfiguredForDevice($(this), device)) {
            return;
          }

          hasConfiguredForDevice = true;

          if (!childRowElementIsHiddenByEmptyColumns($(this), $table)) {
            shouldDisable = false;
            return false;
          }
        });

        if (!hasConfiguredForDevice) {
          shouldDisable = false;
        }
      }

      if (shouldDisable) {
        $toggle.addClass("wcpt-child-row-toggle--disabled");

        if (!$toggle.hasClass("wcpt-child-row-toggle--closed")) {
          $toggle.addClass("wcpt-child-row-toggle--closed");
          $row.removeClass("wcpt-has-child-row--visible");

          if ($childRow && $childRow.length) {
            $childRow.find(".wcpt-child-row__wrapper").hide();
          }
        }
      } else {
        $toggle.removeClass("wcpt-child-row-toggle--disabled");
      }
    });
  }

  function ensureParentChildBindings($container) {
    $container
      .find(".wcpt-child-row")
      .not(".wcpt-fast-store .wcpt-child-row")
      .each(function () {
        var $child = $(this);
        var $parent = $child.prev(".wcpt-row");

        if (!$parent.length) return;

        if (!$child.data("wcpt_parent_row")) {
          $child.data("wcpt_parent_row", $parent);
        }

        if (!$parent.data("wcpt_child_row")) {
          $parent.data("wcpt_child_row", $child);
        }
      });
  }

  /**
   * Binds parent <-> child row references for easier later access
   */
  function registerParentChild() {
    var $child = $(this),
      $parent = $child.prev();

    $child.data("wcpt_parent_row", $parent);
    $parent.data("wcpt_child_row", $child);
  }

  /**
   * Sets background color of a child row to match its parent's first cell (or whole row)
   */
  function setChildRowBg() {
    var $child = $(this),
      $parent = $child.data("wcpt_parent_row");

    // fallback safely in case parent not found
    if (!$parent || !$parent.length) return;

    var parentBg = $parent.css("background-color") || "",
      firstCellBg = $("> td:first-child", $parent).css("background-color"),
      chosenBg =
        firstCellBg && firstCellBg !== "rgba(0, 0, 0, 0)"
          ? firstCellBg
          : parentBg;

    $("> td", $child).css("background-color", chosenBg);
  }

  /**
   * Ensures all cells in table have stable width when child row opened (for visual stability)
   */
  function applyColumnWidthStyles($container) {
    var $firstOpenRow = $container
      .find(
        ".wcpt-row:has(td.wcpt-child-row-toggle:not(.wcpt-child-row-toggle--closed))",
      )
      .first();
    var styleHtml = '<style class="wcpt-child-row-width">';
    var containerSelector = getChildRowContainerSelector($container);
    if ($firstOpenRow.length) {
      $firstOpenRow.children(".wcpt-cell").each(function (index) {
        var width = $(this).outerWidth();
        // Scope styles to a unique table instance on the page.
        styleHtml +=
          containerSelector +
          " .wcpt-row > .wcpt-cell:nth-child(" +
          (index + 1) +
          ") { width: " +
          width +
          "px !important; }";
      });
      styleHtml += "</style>";
      $container.find("style.wcpt-child-row-width").remove();
      $container.append(styleHtml);
    }
  }

  /**
   * Main click handler: toggles child row open/closed for a given row/cell or header cell.
   * Supports accordion_mode: if true, only one child row stays open at a time (unless opening all).
   */
  function toggleChildRow(e) {
    var $clicked = $(this),
      $container = $clicked.closest(".wcpt");

    if ($clicked.hasClass("wcpt-child-row-toggle--disabled")) {
      return;
    }

    // Reconcile bindings if this table was rendered before child-row init hooks.
    ensureParentChildBindings($container);

    // Detect if this is a table heading (bulk open/close)
    var isHeader = !$clicked.is("td");

    if (isHeader) {
      // Header toggle always continues as normal: opens/closes all
      toggleAllChildRows(
        $container,
        !$clicked.hasClass("wcpt-child-row-toggle--closed"),
      );
      updateRowVisibilityMarks($container);
      handleColumnWidths(
        $container,
        !$clicked.hasClass("wcpt-child-row-toggle--closed"),
      );
      $clicked.toggleClass("wcpt-child-row-toggle--closed");
      return;
    }

    var wasClosed = $clicked.hasClass("wcpt-child-row-toggle--closed");

    // If accordion mode is on, and we're opening a row (not closing), close any other open rows first (excluding this one)
    // if (accordion_mode && wasClosed) {
    if (wasClosed) {
      // Find all open toggles except the one being clicked
      $container
        .find("td.wcpt-child-row-toggle:not(.wcpt-child-row-toggle--closed)")
        .each(function () {
          var $otherTd = $(this);
          if (!$otherTd.is($clicked)) {
            // Only close if not this one
            var $otherRow = $otherTd.closest(".wcpt-row");
            var $otherChildRow = $otherRow.data("wcpt_child_row");
            $otherTd.addClass("wcpt-child-row-toggle--closed");
            if ($otherChildRow && $otherChildRow.length) {
              var $otherWrapper = $otherChildRow.find(
                ".wcpt-child-row__wrapper",
              );
              $otherWrapper.slideUp();
            }
          }
        });
    }

    // Now toggle clicked row as usual
    $clicked.toggleClass("wcpt-child-row-toggle--closed");
    var isClosedNow = $clicked.hasClass("wcpt-child-row-toggle--closed");

    // Handle column width stabilization
    handleColumnWidths($container, !isClosedNow);

    // Single row toggle logic
    toggleSingleChildRow($clicked, $container, isClosedNow);

    updateRowVisibilityMarks($container);
  }

  /**
   * Ensures all columns keep their current width (optional: only when opening).
   */
  function handleColumnWidths($container, openingOne) {
    var $openRows = $container.find(
      ".wcpt-row:has(td.wcpt-child-row-toggle:not(.wcpt-child-row-toggle--closed))",
    );
    var $style = $container.find("style.wcpt-child-row-width");
    var containerSelector = getChildRowContainerSelector($container);

    if (openingOne && $openRows.length) {
      // Lock cell widths according to the first row with open toggle
      var $row = $openRows.first();
      var styleHtml = '<style class="wcpt-child-row-width">';
      $row.children(".wcpt-cell").each(function (i) {
        styleHtml +=
          containerSelector +
          " .wcpt-row > .wcpt-cell:nth-child(" +
          (i + 1) +
          ") { width: " +
          $(this).outerWidth() +
          "px !important; }";
      });
      styleHtml += "</style>";
      $style.remove();
      $container.append(styleHtml);
    } else {
      // Only remove width style if ALL now closed
      var allClosed =
        $container.find("td.wcpt-child-row-toggle").length ===
        $container.find(
          "td.wcpt-child-row-toggle.wcpt-child-row-toggle--closed",
        ).length;
      if (allClosed) {
        $style.remove();
      } else {
        applyColumnWidthStyles($container); // fallback to routine (already defined)
      }
    }
  }

  /**
   * Toggle a single row's child row visibility and header icon state.
   */
  function toggleSingleChildRow($clicked, $container, isClosedNow) {
    var $row = $clicked.closest(".wcpt-row");
    var $childRow = $row.data("wcpt_child_row");

    if (
      (!$childRow || !$childRow.length) &&
      $row.next().hasClass("wcpt-child-row")
    ) {
      $childRow = $row.next();
      $row.data("wcpt_child_row", $childRow);
      $childRow.data("wcpt_parent_row", $row);
    }

    if ($childRow && $childRow.length) {
      var $wrapper = $childRow.find(".wcpt-child-row__wrapper");
      if ($row.hasClass("wcpt-has-child-row--visible")) {
        $wrapper.slideUp();
      } else {
        $wrapper.slideDown(function () {
          $container.trigger("wcpt_child_row_revealed");
        });
      }
    }

    // Sync header toggle icon: open header icon if ANY row is open, else close header icon
    var anyOpen =
      $container.find(
        "td.wcpt-child-row-toggle:not(.wcpt-child-row-toggle--closed)",
      ).length > 0;
    var $headerToggles = $container.find("th.wcpt-child-row-toggle");
    if (anyOpen) {
      $headerToggles.removeClass("wcpt-child-row-toggle--closed");
    } else {
      $headerToggles.addClass("wcpt-child-row-toggle--closed");
    }
  }

  /**
   * Toggle all child rows via the header toggle cell.
   * Support "close all" even if accordion_mode is enabled.
   */
  function toggleAllChildRows($container, closing) {
    var $tdToggles = $container.find("td.wcpt-child-row-toggle");
    $tdToggles.each(function () {
      var $td = $(this);

      if ($td.hasClass("wcpt-child-row-toggle--disabled")) {
        return;
      }

      var $row = $td.closest(".wcpt-row");
      var $childRow = $row.data("wcpt_child_row");
      var $wrapper = $childRow
        ? $childRow.find(".wcpt-child-row__wrapper")
        : $();
      if (closing) {
        if (!$td.hasClass("wcpt-child-row-toggle--closed")) {
          $td.addClass("wcpt-child-row-toggle--closed");
          if ($childRow && $wrapper.length) $wrapper.slideUp();
        }
      } else {
        if ($td.hasClass("wcpt-child-row-toggle--closed")) {
          $td.removeClass("wcpt-child-row-toggle--closed");
          if ($childRow && $wrapper.length) {
            $wrapper.slideDown(function () {
              $container.trigger("wcpt_child_row_revealed");
            });
          }
        }
      }
    });
    // If opening bulk, re-apply width stabilization
    if (!closing) {
      applyColumnWidthStyles($container);
    } else {
      // Always remove width stabilization on close all
      var $style = $container.find("style.wcpt-child-row-width");
      $style.remove();
    }
  }

  /**
   * Add or remove .wcpt-has-child-row--visible on rows according to open toggle state (for CSS effects).
   */
  function updateRowVisibilityMarks($container) {
    $container.find("td.wcpt-child-row-toggle").each(function () {
      var $td = $(this);
      var $row = $td.closest(".wcpt-row");
      // Use a short delay to let animations run and class state stabilize
      setTimeout(function () {
        if ($td.hasClass("wcpt-child-row-toggle--closed")) {
          $row.removeClass("wcpt-has-child-row--visible");
        } else {
          $row.addClass("wcpt-has-child-row--visible");
        }
      }, 100);
    });
  }

  /**
   * Handler: clicking anywhere in "click-anywhere" parent row will toggle child,
   * but not if clicking on interactive/child row controls or links.
   */
  function toggleChildRowAnywhere(e) {
    var $row = $(this).closest(".wcpt-row");
    var $toggle = $(".wcpt-child-row-toggle", $row);

    if ($toggle.hasClass("wcpt-child-row-toggle--disabled")) {
      return;
    }

    var ignoreSelectors = [
      ".wcpt-child-row-toggle",
      "a",
      ".wcpt-tooltip",
      "input",
      "button",
      ".wcpt-button",
      ".wcpt-link",
      ".wcpt-quantity",
    ].join(", ");
    if (!$(e.target).closest(ignoreSelectors).length) {
      $(".wcpt-child-row-toggle", $row).click();
    }
  }

  /** Highlighting logic for hover grouping (parent and child row highlight effects) **/
  function parentRowMouseenter() {
    var $parent = $(this),
      $child = $parent.data("wcpt_child_row");
    if ($child && $child.length) {
      $child.addClass("wcpt-parent-row-hovered");
    }
  }

  function parentRowMouseleave() {
    var $parent = $(this),
      $child = $parent.data("wcpt_child_row");
    if ($child && $child.length) {
      $child.removeClass("wcpt-parent-row-hovered");
    }
  }

  function childRowMouseenter() {
    var $child = $(this),
      $parent = $child.data("wcpt_parent_row");
    if ($parent && $parent.length) {
      $parent.addClass("wcpt-child-row-hovered");
    }
  }

  function childRowMouseleave() {
    var $child = $(this),
      $parent = $child.data("wcpt_parent_row");
    if ($parent && $parent.length) {
      $parent.removeClass("wcpt-child-row-hovered");
    }
  }
})(jQuery);

// module: instant search
(function ($) {
  $("body").on("wcpt_after_every_load", ".wcpt", init_instant_search);

  // -- add instant search html class on $search and stop 'enter' key handler
  function init_instant_search() {
    var $container = $(this),
      $search = $(".wcpt-search-wrapper", $container);

    if (
      wcpt_util.get_sc_attrs($container).instant_search &&
      !$search.hasClass("wcpt-instant-search")
    ) {
      $search.addClass("wcpt-instant-search");
      $(".wcpt-instant-search .wcpt-search-input", $container).on(
        "keydown",
        function (e) {
          if (e.keyCode === 13 || e.which === 13) {
            e.stopPropagation();
          }
        },
      );
    } else {
      $search.removeClass("wcpt-instant-search");
    }
  }

  function get_instant_search_words(val) {
    return val.split(/\s+/).filter(Boolean);
  }

  // Per-column text cache; each search word must match at least one column.
  function get_instant_search_cell_texts($row) {
    var texts = $row.data("wcpt_instant_search_cell_texts");
    if (!texts) {
      texts = [];
      $row.children(".wcpt-cell").each(function () {
        texts.push($(this).text().toLowerCase().trim());
      });
      if (!texts.length) {
        texts = [$row.text().toLowerCase().trim()];
      }
      $row.data("wcpt_instant_search_cell_texts", texts);
    }
    return texts;
  }

  function row_matches_instant_search($row, val) {
    var words = get_instant_search_words(val),
      cellTexts = get_instant_search_cell_texts($row),
      w,
      c,
      wordMatch;

    for (w = 0; w < words.length; w++) {
      wordMatch = false;
      for (c = 0; c < cellTexts.length; c++) {
        if (cellTexts[c].indexOf(words[w]) !== -1) {
          wordMatch = true;
          break;
        }
      }
      if (!wordMatch) {
        return false;
      }
    }
    return true;
  }

  // -- search logic
  $("body").on(
    "keyup input",
    ".wcpt-instant-search .wcpt-search-input",
    function (e) {
      var $this = $(this),
        val = $this.val().toLowerCase().trim(),
        $wcpt = $this.closest(".wcpt"),
        $table = $(".wcpt-table:visible:not(.frzTbl-clone-table)", $wcpt),
        $rows = $(".wcpt-row", $table);

      if (!val) {
        $rows.removeClass("wcpt-row--instant-search-hidden");
      } else {
        $rows.each(function () {
          var $this = $(this),
            match = row_matches_instant_search($this, val);

          if (match) {
            $this.removeClass("wcpt-row--instant-search-hidden");
          } else {
            $this.addClass("wcpt-row--instant-search-hidden");
          }

          // child row -- reveal both if either has match
          if ($this.hasClass("wcpt-child-row")) {
            $parent_row = $this.data("wcpt_parent_row");

            if (
              !$this.hasClass("wcpt-row--instant-search-hidden") ||
              !$parent_row.hasClass("wcpt-row--instant-search-hidden")
            ) {
              $this
                .add($parent_row)
                .removeClass("wcpt-row--instant-search-hidden");
            }
          }
        });

        // show category group headings if it has search results
        $rows.filter(".wcpt-row--category-heading").each(function () {
          var $this = $(this),
            cat_slug = $this.attr("data-wcpt-group-by-category-slug");

          if (
            $rows.filter(
              '[data-wcpt-group-by-category-slug="' + cat_slug + '"]:visible',
            ).length
          ) {
            $this.removeClass("wcpt-row--instant-search-hidden");
          }
        });
      }

      wcpt_util.assign_even_odd_row_classes($table);
    },
  );
})(jQuery);

// module: instant sort
(function ($) {
  function get_instant_sort_params_for_heading(
    $sorting_icons,
    all_sort_params,
  ) {
    var current_sort_params = {};

    if (!$sorting_icons || !$sorting_icons.length || !all_sort_params) {
      return current_sort_params;
    }

    // Preferred: match by element id class (wcpt-{id})
    $.each(all_sort_params.column_heading || {}, function (id, params) {
      if ($sorting_icons.hasClass("wcpt-" + id)) {
        current_sort_params = $.extend({}, params);
        return false;
      }
    });

    if (!$.isEmptyObject(current_sort_params) && current_sort_params.orderby) {
      return current_sort_params;
    }

    // Fallback: match by data attributes on the sorting icons.
    // Needed when heading.sorting ids were regenerated and no longer match
    // the keys stored in data-wcpt-instant-sort-params.
    var orderby = $sorting_icons.attr("data-wcpt-orderby") || "",
      meta_key = (
        $sorting_icons.attr("data-wcpt-meta-key") || ""
      ).toLowerCase(),
      orderby_attribute = (
        $sorting_icons.attr("data-wcpt-orderby-attribute") || ""
      ).toLowerCase(),
      orderby_taxonomy = (
        $sorting_icons.attr("data-wcpt-orderby-taxonomy") || ""
      ).toLowerCase();

    if (!orderby) {
      return {};
    }

    $.each(all_sort_params.column_heading || {}, function (id, params) {
      if (!params || params.orderby !== orderby) {
        return;
      }

      if (
        -1 !== $.inArray(orderby, ["meta_value", "meta_value_num"]) &&
        String(params.meta_key || "")
          .toLowerCase()
          .trim() !== meta_key
      ) {
        return;
      }

      if (
        -1 !== $.inArray(orderby, ["attribute", "attribute_num"]) &&
        String(params.orderby_attribute || "")
          .toLowerCase()
          .trim() !== orderby_attribute
      ) {
        return;
      }

      if (
        orderby === "taxonomy" &&
        String(params.orderby_taxonomy || "")
          .toLowerCase()
          .trim() !== orderby_taxonomy
      ) {
        return;
      }

      current_sort_params = $.extend({}, params);
      return false;
    });

    return current_sort_params;
  }

  function get_instant_sort_heading_icons($wcpt, id, option_sort_params) {
    var $sorting_icons = $(".wcpt-" + id, $wcpt);

    if ($sorting_icons.length) {
      return $sorting_icons;
    }

    // Fallback when icon class id doesn't match the params key
    return $(".wcpt-sorting-icons", $wcpt).filter(function () {
      var $icons = $(this),
        orderby = $icons.attr("data-wcpt-orderby") || "",
        meta_key = ($icons.attr("data-wcpt-meta-key") || "").toLowerCase(),
        orderby_attribute = (
          $icons.attr("data-wcpt-orderby-attribute") || ""
        ).toLowerCase(),
        orderby_taxonomy = (
          $icons.attr("data-wcpt-orderby-taxonomy") || ""
        ).toLowerCase();

      if (!option_sort_params || orderby !== option_sort_params.orderby) {
        return false;
      }

      if (
        -1 !== $.inArray(orderby, ["meta_value", "meta_value_num"]) &&
        String(option_sort_params.meta_key || "")
          .toLowerCase()
          .trim() !== meta_key
      ) {
        return false;
      }

      if (
        -1 !== $.inArray(orderby, ["attribute", "attribute_num"]) &&
        String(option_sort_params.orderby_attribute || "")
          .toLowerCase()
          .trim() !== orderby_attribute
      ) {
        return false;
      }

      if (
        orderby === "taxonomy" &&
        String(option_sort_params.orderby_taxonomy || "")
          .toLowerCase()
          .trim() !== orderby_taxonomy
      ) {
        return false;
      }

      return true;
    });
  }

  // -- init
  $("body").on("wcpt_after_every_load", ".wcpt", init_instant_sort);

  function init_instant_sort() {
    var $this = $(this),
      sc_attrs = $this.data("wcpt_sc_attrs");

    if (sc_attrs.instant_sort) {
      // attach data
      var sort_data = [];
      $(
        ".wcpt-row:not(.wcpt-child-row):not(.wcpt-row--category-heading)",
        $this,
      ).each(function () {
        var $this = $(this),
          id = $this.attr("data-wcpt-product-id"),
          variation_id = $this.attr("data-wcpt-variation-id"),
          product_sort_data = $.extend(
            {},
            {
              id: id,
              variation_id: variation_id,
            },
            JSON.parse($this.attr("data-wcpt-instant-sort-props")),
          );
        sort_data.push(product_sort_data);
      });

      $this.data("wcpt_sort_data", sort_data);

      // replace handlers
      wcpt_util.run_once_on_container(
        $this,
        "wcpt_instant_sort_init",
        function ($container) {
          // -- column heading sort icons handler

          // -- -- remove previous handlers and the init html class on container
          $container.off(
            "click.wcpt_sort_by_column_headings",
            ".wcpt-heading.wcpt-sortable",
          );

          // -- -- attach new handlers
          $container.on(
            "click.wcpt_instant_sort",
            ".wcpt-heading.wcpt-sortable",
            function (e) {
              var $this = $(this),
                $sorting_icons = $(".wcpt-sorting-icons", $this),
                new_order = $sorting_icons.hasClass("wcpt-sorting-asc")
                  ? "desc"
                  : "asc",
                $wcpt = $this.closest(".wcpt"),
                all_sort_params = JSON.parse(
                  $wcpt.attr("data-wcpt-instant-sort-params"),
                ),
                current_sort_params = get_instant_sort_params_for_heading(
                  $sorting_icons,
                  all_sort_params,
                );

              // If heading icons aren't linked to instant-sort params (id mismatch),
              // fall back to the regular AJAX column-heading sort.
              if (
                $.isEmptyObject(current_sort_params) ||
                !current_sort_params.orderby
              ) {
                return window.wcpt_column_heading_sort_handler.call(this, e);
              }

              $.extend(current_sort_params, { order: new_order });

              wcpt_instant_sort(current_sort_params, $wcpt);

              instant_sort_ui_feedback(current_sort_params, $wcpt);
            },
          );

          // -- 'Sort By' dropdown handler
          $container.on(
            "change.wcpt_instant_sort",
            '[data-wcpt-filter="sort_by"] input[type="radio"]',
            function (e) {
              e.stopPropagation(); // block access to wcpt regular sort handler

              var $this = $(this),
                $option = $this.closest(".wcpt-option, .wcpt-dropdown-option"), // @TODO include dropdown option
                $wcpt = $this.closest(".wcpt"),
                all_sort_params = JSON.parse(
                  $wcpt.attr("data-wcpt-instant-sort-params"),
                ),
                index = $option.index(),
                current_sort_params = all_sort_params.dropdown[index];

              wcpt_instant_sort(current_sort_params, $wcpt);

              instant_sort_ui_feedback(current_sort_params, $wcpt);
            },
          );
        },
      );
    }
  }

  function instant_sort_ui_feedback(current_sort_params, $wcpt) {
    var all_sort_params = JSON.parse(
      $wcpt.attr("data-wcpt-instant-sort-params"),
    );

    if (
      -1 !== $.inArray(current_sort_params.orderby, ["rating", "price-desc"])
    ) {
      current_sort_params.order = "desc";
    }

    if (current_sort_params.orderby == "price-desc") {
      current_sort_params.orderby = "price";
    }

    // 'Sort By' dropdown (or row)
    $.each(
      all_sort_params["dropdown"],
      function (dropdown_option_index, option_sort_params) {
        if (
          -1 !== $.inArray(option_sort_params.orderby, ["rating", "price-desc"])
        ) {
          option_sort_params.order = "desc";
        }

        if (option_sort_params.orderby == "price-desc") {
          option_sort_params.orderby = "price";
        }

        if (
          current_sort_params.orderby !== option_sort_params.orderby ||
          (current_sort_params.order &&
            current_sort_params.order.toLowerCase() !==
              option_sort_params.order.toLowerCase()) ||
          (current_sort_params.orderby == "meta_key" &&
            current_sort_params.meta_key &&
            current_sort_params.meta_key.toLowerCase() !==
              option_sort_params.meta_key.toLowerCase()) ||
          (-1 !==
            $.inArray(current_sort_params.orderby, [
              "attribute",
              "attribute_num",
            ]) &&
            current_sort_params.orderby_attribute &&
            current_sort_params.orderby_attribute.toLowerCase() !==
              option_sort_params.orderby_attribute.toLowerCase()) ||
          (current_sort_params.orderby == "taxonomy" &&
            current_sort_params.orderby_taxonomy &&
            current_sort_params.orderby_taxonomy.toLowerCase() !==
              option_sort_params.orderby_taxonomy.toLowerCase())
        ) {
          return;
        }

        var $dropdown = $('[data-wcpt-filter="sort_by"]', $wcpt), // might be row
          $selected_input = $dropdown.find("input").eq(dropdown_option_index),
          $selected_option = $selected_input.closest(
            ".wcpt-dropdown-option, .wcpt-option",
          ),
          $heading_label = $(".wcpt-dropdown-label", $dropdown);

        $heading_label.text($("span", $selected_option).text());
        $selected_input.prop("checked", true);
        $selected_option
          .addClass("wcpt-active")
          .siblings()
          .removeClass("wcpt-active");

        $dropdown.removeClass("wcpt-open");
      },
    );

    // 'Sorting' column heading icons
    $.each(
      all_sort_params["column_heading"],
      function (id, option_sort_params) {
        if (
          current_sort_params.orderby !== option_sort_params.orderby ||
          ($.inArray(current_sort_params.orderby, [
            "meta_value",
            "meta_value_num",
          ]) &&
            current_sort_params.meta_key &&
            current_sort_params.meta_key.toLowerCase() !==
              option_sort_params.meta_key.toLowerCase()) ||
          (-1 !==
            $.inArray(current_sort_params.orderby, [
              "attribute",
              "attribute_num",
            ]) &&
            current_sort_params.orderby_attribute &&
            current_sort_params.orderby_attribute.toLowerCase() !==
              option_sort_params.orderby_attribute.toLowerCase()) ||
          (current_sort_params.orderby == "taxonomy" &&
            current_sort_params.orderby_taxonomy &&
            current_sort_params.orderby_taxonomy.toLowerCase() !==
              option_sort_params.orderby_taxonomy.toLowerCase())
        ) {
          return;
        }

        var $sorting_icons = get_instant_sort_heading_icons(
            $wcpt,
            id,
            option_sort_params,
          ),
          new_order = current_sort_params.order.toLowerCase();

        if (!$sorting_icons.length) {
          return;
        }

        // UI feedback
        $(".wcpt-sorting-icons", $wcpt).removeClass(
          "wcpt-sorting-asc wcpt-sorting-desc",
        );
        $(".wcpt-sorting-icon", $wcpt).removeClass("wcpt-active wcpt-inactive");

        if (new_order == "asc") {
          $sorting_icons
            .addClass("wcpt-sorting-asc")
            .removeClass("wcpt-sorting-desc");
        } else {
          $sorting_icons
            .addClass("wcpt-sorting-desc")
            .removeClass("wcpt-sorting-asc");
        }

        $(".wcpt-sorting-" + new_order + "-icon", $sorting_icons).addClass(
          "wcpt-active",
        );
      },
    );
  }

  window.wcpt_instant_sort = function (params, $wcpt) {
    var sort_data = $wcpt.data("wcpt_sort_data");

    if (!params.order) {
      params.order = "asc";
    }

    params.order = params.order.toLowerCase();

    if (-1 !== $.inArray(params.orderby, ["price-desc", "rating"])) {
      params.order = "desc";
    }

    switch (params.orderby) {
      case "title":
        sort_data.sort(function (a, b) {
          return params.order == "asc"
            ? a.title.localeCompare(b.title)
            : b.title.localeCompare(a.title);
        });

        break;

      case "sku": // as text
        sort_data.sort(function (a, b) {
          return params.order == "asc"
            ? a.sku.localeCompare(b.sku)
            : b.sku.localeCompare(a.sku);
        });

        break;

      case "sku_num":
        sort_data.sort(function (a, b) {
          var a_sku_num = isNaN(parseFloat(a.sku)) ? 0 : parseFloat(a.sku),
            b_sku_num = isNaN(parseFloat(b.sku)) ? 0 : parseFloat(b.sku);

          return params.order == "asc"
            ? a_sku_num - b_sku_num
            : b_sku_num - a_sku_num;
        });

        break;

      case "menu_order":
        sort_data.sort(function (a, b) {
          return params.order == "asc"
            ? a.menu_order - b.menu_order
            : b.menu_order - a.menu_order;
        });

        break;

      case "price":
      case "price-desc":
        sort_data.sort(function (a, b) {
          var a_price = a.price,
            b_price = b.price;

          if (params.order == "asc" && a.min_price) {
            a_price = a.min_price;
          }

          if (params.order == "desc" && a.max_price) {
            a_price = a.max_price;
          }

          if (params.order == "asc" && b.min_price) {
            b_price = b.min_price;
          }

          if (params.order == "desc" && b.max_price) {
            b_price = b.max_price;
          }

          return params.order == "asc" ? a_price - b_price : b_price - a_price;
        });

        break;

      case "meta_value": // as text
        sort_data.sort(function (a, b) {
          var key = "meta_value__" + params.meta_key,
            a_meta = a[key] == null ? "" : String(a[key]),
            b_meta = b[key] == null ? "" : String(b[key]);

          return params.order == "asc"
            ? a_meta.localeCompare(b_meta)
            : b_meta.localeCompare(a_meta);
        });

        break;

      case "meta_value_num":
        sort_data.sort(function (a, b) {
          var key = "meta_value__" + params.meta_key,
            a_meta = a[key],
            b_meta = b[key];

          var a_meta_num = isNaN(parseFloat(a_meta)) ? 0 : parseFloat(a_meta),
            b_meta_num = isNaN(parseFloat(b_meta)) ? 0 : parseFloat(b_meta);

          return params.order == "asc"
            ? a_meta_num - b_meta_num
            : b_meta_num - a_meta_num;
        });

        break;

      case "attribute": // as text
        sort_data.sort(function (a, b) {
          var key = "attribute__" + params.orderby_attribute,
            a_val = a[key] == null ? "" : String(a[key]),
            b_val = b[key] == null ? "" : String(b[key]);

          return params.order == "asc"
            ? a_val.localeCompare(b_val)
            : b_val.localeCompare(a_val);
        });

        break;

      case "attribute_num": // as number
        sort_data.sort(function (a, b) {
          var key = "attribute__" + params.orderby_attribute,
            a_val = a[key],
            b_val = b[key];

          var a_val_num = isNaN(parseFloat(a_val)) ? 0 : parseFloat(a_val),
            b_val_num = isNaN(parseFloat(b_val)) ? 0 : parseFloat(b_val);

          return params.order == "asc"
            ? a_val_num - b_val_num
            : b_val_num - a_val_num;
        });

        break;

      case "taxonomy": // as text
        sort_data.sort(function (a, b) {
          var key = "taxonomy__" + params.orderby_taxonomy,
            a_val = a[key] == null ? "" : String(a[key]),
            b_val = b[key] == null ? "" : String(b[key]);

          return params.order == "asc"
            ? a_val.localeCompare(b_val)
            : b_val.localeCompare(a_val);
        });

        break;

      case "brand": // product_brand taxonomy (same prop key as taxonomy sort)
        sort_data.sort(function (a, b) {
          var key = "taxonomy__product_brand",
            a_val = a[key] || "",
            b_val = b[key] || "";

          return params.order == "asc"
            ? a_val.localeCompare(b_val)
            : b_val.localeCompare(a_val);
        });

        break;

      case "taxonomy_num": // as number
        sort_data.sort(function (a, b) {
          var a_val = a["taxonomy__" + params.orderby_taxonomy],
            b_val = b["taxonomy__" + params.orderby_taxonomy];

          var a_val_num = isNaN(parseFloat(a_val)) ? 0 : parseFloat(a_val),
            b_val_num = isNaN(parseFloat(b_val)) ? 0 : parseFloat(b_val);

          return params.order == "asc"
            ? a_val_num - b_val_num
            : b_val_num - a_val_num;
        });

        break;

      case "category":
        sort_data.sort(function (a, b) {
          return params.order == "asc"
            ? a.category.localeCompare(b.category)
            : b.category.localeCompare(a.category);
        });

      case "date":
      case "popularity":
      case "id":
      case "rating":
        sort_data.sort(function (a, b) {
          return params.order == "asc"
            ? a[params.orderby] - b[params.orderby]
            : b[params.orderby] - a[params.orderby];
        });

        break;

      default:
        break;
    }

    // render
    $.each(sort_data, function (index, product_sort_data) {
      var $row = false;
      if (product_sort_data.variation_id) {
        // variation
        $row = $wcpt.find(
          '.wcpt-row[data-wcpt-variation-id="' +
            product_sort_data.variation_id +
            '"]',
        );
      } else {
        // other
        $row = $wcpt.find(
          '.wcpt-row[data-wcpt-product-id="' + product_sort_data.id + '"]',
        );
      }

      $row.each(function () {
        var $this = $(this),
          $tbody = $this.closest("tbody");
        $this.detach().appendTo($tbody);
      });
    });

    // -- group by category
    if (
      wcpt_util.get_sc_attrs($wcpt)[
        wcpt_util.get_device() + "_group_by_category"
      ]
    ) {
      $(
        $(".wcpt-row:not(.wcpt-row--category-heading)", $wcpt).get().reverse(),
      ).each(function () {
        var $this = $(this),
          cat_slug = $this.attr("data-wcpt-group-by-category-slug"),
          $category_heading = $this.siblings(
            '.wcpt-row--category-heading[data-wcpt-group-by-category-slug="' +
              cat_slug +
              '"]',
          );
        $this.detach().insertAfter($category_heading);
      });
    }

    wcpt_util.assign_even_odd_row_classes($(".wcpt-table", $wcpt));
  };
})(jQuery);

// module: download csv
(function ($) {
  $("body").on("click", ".wcpt-csv-download", function () {
    var $this = $(this),
      file_name = $this.attr("data-wcpt-file-name"),
      include_all_products = $this.attr("data-wcpt-csv-include-all-products"),
      $container = $this.closest(".wcpt"),
      encrypted_query_vars = $container.attr("data-wcpt-encrypted-query-vars"),
      encrypted_user_filters = $container.attr(
        "data-wcpt-encrypted-user-filters",
      ),
      encrypted_columns = $this.attr("data-wcpt-csv-encrypted-columns"),
      table_id = $this.closest(".wcpt").attr("data-wcpt-table-id");

    if ($this.hasClass("wcpt-disabled")) {
      return;
    }

    $this.addClass("wcpt-disabled wcpt-loading");

    var request_data = {
      wcpt_csv_include_all_products: include_all_products,
      wcpt_csv_encrypted_query_vars: encrypted_query_vars,
      wcpt_csv_encrypted_user_filters: encrypted_user_filters,
      wcpt_csv_encrypted_columns: encrypted_columns,
      wcpt_csv_table_id: table_id,
    };

    // Front-end filtering never sends the filtered query to the server.
    // The rows already on the page are the products this download should use.
    if (
      $container.attr("data-wcpt-fast-filters") === "1" &&
      window.wcptFastCsvProductIds
    ) {
      var fast_ids = window.wcptFastCsvProductIds(
        $container,
        !!include_all_products,
      );
      if (fast_ids) {
        request_data.wcpt_csv_use_product_ids = "1";
        request_data.wcpt_csv_product_ids = fast_ids.join(",");
      }
    }

    // All-pages export reads the ID list the table already cached.
    if (include_all_products) {
      var sorted_ids_key = $container.attr(
          "data-wcpt-encrypted-sbc-sorted-ids-key",
        ),
        export_query = $container.attr("data-wcpt-encrypted-csv-export-query");
      if (sorted_ids_key) {
        request_data.wcpt_encrypted_attrs = {};
        request_data.wcpt_encrypted_attrs[
          "data-wcpt-encrypted-sbc-sorted-ids-key"
        ] = sorted_ids_key;
      }
      if (export_query) {
        request_data.wcpt_csv_encrypted_export_query = export_query;
      }
    }

    $.ajax({
      url: wcpt_params.wc_ajax_url.replace("%%endpoint%%", "wcpt_get_csv"),
      method: "POST", // @todo: change to GET
      data: request_data,
    })
      .done(function (json_data) {
        build_csv_and_download(json_data, file_name);
      })
      .always(function () {
        $this.removeClass("wcpt-disabled wcpt-loading");
      });
  });

  function build_csv_and_download(json_data, file_name) {
    var csv = "";
    $.each(json_data, function (_, row) {
      $.each(row, function (_, val) {
        csv += val + ",";
      });
      csv = csv.slice(0, -1) + "\n";
    });

    var $pseudo_link = $("<a>", {
      href: "data:Application/octet-stream," + encodeURIComponent(csv),
      download: file_name + ".csv",
    });

    $pseudo_link.appendTo("body").get(0).click();
    $pseudo_link.remove();
  }
})(jQuery);

// module: reveal sidebar
(function ($) {
  function get_reveal_sidebar_parts($from) {
    var $container = $from.closest(".wcpt"),
      $wrapper = $container.find(".wcpt-navigation-wrapper").first(),
      $button = $wrapper.find(".wcpt-header .wcpt-reveal-sidebar"),
      $sidebar = $wrapper.children(".wcpt-left-sidebar");

    return {
      $container: $container,
      $wrapper: $wrapper,
      $button: $button,
      $sidebar: $sidebar,
    };
  }

  function save_reveal_sidebar_scroll($from) {
    var parts = get_reveal_sidebar_parts($from),
      $container = parts.$container,
      $sidebar = parts.$sidebar,
      sidebar,
      scrollTop,
      anchorEl,
      $filter,
      active;

    if (!$container.length || !$sidebar.length || !$sidebar[0]) {
      return;
    }

    sidebar = $sidebar[0];
    scrollTop = sidebar.scrollTop;
    $container.data("wcpt-reveal-sidebar-scroll", scrollTop);

    // Prefer the focused control; otherwise the first filter intersecting
    // the current viewport — used to re-align after content height shifts.
    active = document.activeElement;
    if (active && sidebar.contains(active)) {
      anchorEl = active.closest(".wcpt-filter, .wcpt-search");
    }

    if (!anchorEl) {
      $sidebar.find(".wcpt-filter, .wcpt-search").each(function () {
        if (this.offsetTop + this.offsetHeight > scrollTop) {
          anchorEl = this;
          return false;
        }
      });
    }

    if (!anchorEl) {
      $container.removeData("wcpt-reveal-sidebar-scroll-anchor");
      return;
    }

    $filter = $(anchorEl).closest(".wcpt-filter");
    $container.data("wcpt-reveal-sidebar-scroll-anchor", {
      filter: $filter.attr("data-wcpt-filter") || "",
      taxonomy: $filter.attr("data-wcpt-taxonomy") || "",
      metaKey:
        $filter.attr("data-wcpt-meta-key") ||
        $filter.attr("data-wcpt-meta_key") ||
        "",
      isSearch: $(anchorEl).closest(".wcpt-search").length > 0,
      viewOffset: anchorEl.offsetTop - scrollTop,
    });
  }

  function find_reveal_sidebar_scroll_anchor($sidebar, anchor) {
    var $match = $();

    if (!anchor) {
      return $match;
    }

    if (anchor.isSearch) {
      return $sidebar.find(".wcpt-search").first();
    }

    if (!anchor.filter) {
      return $match;
    }

    $match = $sidebar.find(
      '.wcpt-filter[data-wcpt-filter="' + anchor.filter + '"]',
    );

    if (anchor.taxonomy) {
      $match = $match.filter('[data-wcpt-taxonomy="' + anchor.taxonomy + '"]');
    }

    if (anchor.metaKey) {
      $match = $match.filter(function () {
        var $this = $(this);
        return (
          $this.attr("data-wcpt-meta-key") === anchor.metaKey ||
          $this.attr("data-wcpt-meta_key") === anchor.metaKey
        );
      });
    }

    return $match.first();
  }

  function restore_reveal_sidebar_scroll($from) {
    var parts = get_reveal_sidebar_parts($from),
      $container = parts.$container,
      $sidebar = parts.$sidebar,
      scroll = $container.data("wcpt-reveal-sidebar-scroll"),
      anchor = $container.data("wcpt-reveal-sidebar-scroll-anchor"),
      $anchor,
      sidebar;

    if (!$sidebar.length || !$sidebar[0] || typeof scroll === "undefined") {
      return;
    }

    sidebar = $sidebar[0];
    $anchor = find_reveal_sidebar_scroll_anchor($sidebar, anchor);

    if ($anchor.length) {
      sidebar.scrollTop = Math.max(0, $anchor[0].offsetTop - anchor.viewOffset);
    } else {
      sidebar.scrollTop = scroll;
    }
  }

  // Re-apply after layout settles — early restore can get clamped while the
  // panel's scrollHeight is still shrinking/growing, which drifts scroll up.
  function schedule_reveal_sidebar_scroll_restore($from) {
    var $container = $from.closest(".wcpt");

    $container.data("wcpt-reveal-sidebar-scroll-pending", true);
    restore_reveal_sidebar_scroll($container);

    requestAnimationFrame(function () {
      restore_reveal_sidebar_scroll($container);
      requestAnimationFrame(function () {
        restore_reveal_sidebar_scroll($container);
        $container.removeData("wcpt-reveal-sidebar-scroll-pending");
      });
    });
  }

  function close_reveal_sidebar($from) {
    var parts = $from && $from.length ? get_reveal_sidebar_parts($from) : null,
      $wrappers = parts
        ? parts.$wrapper
        : $(".wcpt-navigation-wrapper--sidebar-open");

    $wrappers.each(function () {
      var $wrapper = $(this),
        $container = $wrapper.closest(".wcpt");

      $wrapper
        .removeClass("wcpt-navigation-wrapper--sidebar-open")
        .find("> .wcpt-left-sidebar")
        .attr("aria-hidden", "true");
      $wrapper
        .find(".wcpt-header .wcpt-reveal-sidebar")
        .attr("aria-expanded", "false");
      $container.data("wcpt-reveal-sidebar-open", false);
    });

    $(".wcpt-reveal-sidebar-backdrop").remove();
    if (!$(".wcpt-navigation-wrapper--sidebar-open").length) {
      $("body").removeClass("wcpt-reveal-sidebar-on");
    }
  }

  function is_phone_device() {
    return (
      window.wcpt_params && $(window).width() <= wcpt_params.breakpoints.phone
    );
  }

  // Phone uses the normal responsive flatten — strip overlay mode entirely
  function disable_reveal_sidebar_on_phone($container) {
    var parts = get_reveal_sidebar_parts($container),
      $wrapper = parts.$wrapper,
      $button = parts.$button,
      $sidebar = parts.$sidebar;

    close_reveal_sidebar($container);
    $wrapper.removeClass(
      "wcpt-navigation-wrapper--reveal-sidebar wcpt-navigation-wrapper--sidebar-open",
    );
    if ($button.length) {
      $button
        .addClass("wcpt-reveal-sidebar--unavailable")
        .attr("aria-expanded", "false")
        .removeAttr("aria-controls");
    }
    if ($sidebar.length) {
      $sidebar.removeAttr("aria-hidden id");
    }
    $container.removeData("wcpt-reveal-sidebar-open");
  }

  function open_reveal_sidebar($from, skip_animation) {
    var parts = get_reveal_sidebar_parts($from),
      $container = parts.$container,
      $wrapper = parts.$wrapper,
      $button = parts.$button,
      $sidebar = parts.$sidebar;

    if (is_phone_device()) {
      return;
    }

    if (
      !$sidebar.length ||
      !$button.length ||
      $button.hasClass("wcpt-reveal-sidebar--unavailable")
    ) {
      return;
    }

    // When restoring after a table refresh, open instantly (no slide-in)
    if (skip_animation) {
      $sidebar.addClass("wcpt-reveal-sidebar--no-anim");
    }

    $wrapper.addClass("wcpt-navigation-wrapper--sidebar-open");
    $button.attr("aria-expanded", "true");
    $sidebar.attr("aria-hidden", "false");
    $container.data("wcpt-reveal-sidebar-open", true);

    $("body").addClass("wcpt-reveal-sidebar-on");
    if (!$(".wcpt-reveal-sidebar-backdrop").length) {
      $("body").append('<div class="wcpt-reveal-sidebar-backdrop"></div>');
    }

    if (skip_animation) {
      // force reflow so the "open" state applies without transition, then
      // restore transitions for subsequent interactions
      $sidebar[0].offsetHeight;
      $sidebar.removeClass("wcpt-reveal-sidebar--no-anim");
      // HTML replace resets scroll; put the panel back where the user was
      schedule_reveal_sidebar_scroll_restore($container);
    }
  }

  function init_reveal_sidebar() {
    var $container = $(this),
      parts = get_reveal_sidebar_parts($container),
      $wrapper = parts.$wrapper,
      $button = parts.$button,
      $sidebar = parts.$sidebar;

    // On phone, hide reveal and let default responsive sidebar flattening run
    if (is_phone_device()) {
      if (
        $button.length ||
        $wrapper.hasClass("wcpt-navigation-wrapper--reveal-sidebar")
      ) {
        disable_reveal_sidebar_on_phone($container);
      }
      return;
    }

    if (!$button.length) {
      $wrapper.removeClass(
        "wcpt-navigation-wrapper--reveal-sidebar wcpt-navigation-wrapper--sidebar-open",
      );
      return;
    }

    if (!$sidebar.length) {
      $button.addClass("wcpt-reveal-sidebar--unavailable");
      return;
    }

    var table_id = $container.attr("data-wcpt-table-id"),
      sidebar_id = "wcpt-reveal-sidebar-" + table_id;

    $wrapper.addClass("wcpt-navigation-wrapper--reveal-sidebar");
    $button.removeClass("wcpt-reveal-sidebar--unavailable").attr({
      "aria-controls": sidebar_id,
      "aria-expanded": "false",
    });
    $sidebar.attr({
      id: sidebar_id,
      "aria-hidden": "true",
    });

    // Keep sidebar open across filter refreshes (without re-animating)
    if ($container.data("wcpt-reveal-sidebar-open")) {
      open_reveal_sidebar($container, true);
    }
  }

  $("body")
    .on("wcpt_before_ajax_container_replace", function (e, data) {
      if (data && data.$container && data.$container.length) {
        save_reveal_sidebar_scroll(data.$container);
      }
    })
    .on("wcpt_layout", ".wcpt", function () {
      var $container = $(this);
      if (is_phone_device()) {
        disable_reveal_sidebar_on_phone($container);
        return;
      }

      // Re-enable overlay mode when leaving phone width
      init_reveal_sidebar.call(this);

      if (
        $container.data("wcpt-reveal-sidebar-open") &&
        $container.data("wcpt-reveal-sidebar-scroll-pending")
      ) {
        restore_reveal_sidebar_scroll($container);
      }
    })
    .on("wcpt_after_every_load", ".wcpt", init_reveal_sidebar)
    .on("click", ".wcpt-header .wcpt-reveal-sidebar", function (e) {
      e.preventDefault();
      open_reveal_sidebar($(this));
    })
    .on("click", ".wcpt-reveal-sidebar-backdrop", function () {
      close_reveal_sidebar($(".wcpt-navigation-wrapper--sidebar-open").first());
    })
    .on("keydown", function (e) {
      if (e.key === "Escape") {
        close_reveal_sidebar();
      }
    });

  $(function () {
    $(".wcpt").each(function () {
      init_reveal_sidebar.call(this);
    });
  });
})(jQuery);

// module: infinite scroll
(function ($) {
  // controller
  // -- after_every_load handler - attach observer once
  $("body").on("wcpt_after_every_load", ".wcpt", function () {
    var $this__container = $(this),
      sc_attrs = wcpt_util.get_sc_attrs($this__container),
      $infinite_scroll_dots = $(".wcpt-infinite-scroll-dots", $this__container);

    if (!$infinite_scroll_dots.length) {
      return;
    }

    // intersection observer for load trigger
    wcpt_util.run_once_on_container(
      $this__container,
      "wcpt_infinite_scroll_init",
      function ($container) {
        const intersectionObserver = new IntersectionObserver(
          (entries) => {
            if (entries[0].intersectionRatio <= 0) return;

            if (
              !$container.hasClass(
                "wcpt-loading wcpt-infinite-scroll-loading-results",
              )
            ) {
              $container.trigger("wcpt_infinite_scroll");
            }
          },
          { rootMargin: "100px" },
        );
        // start observing
        intersectionObserver.observe($infinite_scroll_dots[0]);
        $this__container.data(
          "wcpt-infinite-scroll-intersection-observer",
          intersectionObserver,
        );
      },
    );

    // fresh dots
    var intersection_observer = $this__container.data(
      "wcpt-infinite-scroll-intersection-observer",
    );
    intersection_observer.observe($infinite_scroll_dots[0]);
  });

  // -- a separate trigger 'wcpt_infinite_scroll' that inits infinite scroll on $wcpt
  $("body").on("wcpt_infinite_scroll", ".wcpt", function () {
    var $this__container = $(this);
    append_next_page($this__container);
  });

  // -- helper: handler
  append_next_page = ($container) => {
    var table_id = wcpt_util.get_table_id($container),
      page_number = wcpt_util.get_current_page_number($container),
      new_query = `${table_id}_paged=${page_number + 1}`,
      append_new_query = true,
      purpose = "infinite_scroll",
      query = window.wcpt_build_ajax_query_string(
        $container,
        new_query,
        append_new_query,
        purpose,
      );

    window.wcpt_fetch_markup_and_apply_callback(
      $container,
      query,
      purpose,
      ajax_success__infinite_scroll,
    );
    $container.removeClass("wcpt-loading");
    $container.addClass("wcpt-infinite-scroll-loading-results");
  };

  // ajax success handler
  function ajax_success__infinite_scroll(response, $container) {
    var $response = $(response),
      $new_container = $response.filter(".wcpt").first();

    if (!$new_container.length) {
      $new_container = $response.find(".wcpt").first();
    }
    if (!$new_container.length) {
      $new_container = $response;
    }

    var $new_rows = $(".wcpt-row", $new_container);
    $(".wcpt-table > tbody", $container).append($new_rows);

    if (
      typeof wcpt_util !== "undefined" &&
      wcpt_util.merge_variable_switch_cf_from_response
    ) {
      wcpt_util.merge_variable_switch_cf_from_response(
        response,
        wcpt_util.get_table_id($container),
      );
    }

    if (
      typeof wcpt_util !== "undefined" &&
      wcpt_util.merge_variable_switch_templates_from_response
    ) {
      wcpt_util.merge_variable_switch_templates_from_response(
        $new_container,
        $container,
      );
    }

    $container.attr(
      "data-wcpt-query-string",
      $new_container.attr("data-wcpt-query-string"),
    );
    $container.removeClass("wcpt-infinite-scroll-loading-results");

    // remove infinit scroll dots if results exhausted
    if (!$new_container.find(".wcpt-infinite-scroll-dots").length) {
      $container.find(".wcpt-infinite-scroll-dots").hide();
    }

    $("body").trigger("wcpt_infinite_scroll_after_load", {
      $container: $container,
    });
  }
})(jQuery);

// module: freeze table
(function ($) {
  // @TODO - add init command here as well

  // destroy previous instance before replacing the table
  $("body").on("wcpt_before_ajax_container_replace", (ev, data) => {
    var $freeze_table = wcpt_util.get_freeze_table(data.$container);
    if ($freeze_table) {
      $freeze_table.freezeTable("destroy");
    }
  });

  $("body")
    .on("wcpt-nav-modal-on", function () {
      $(".frzTbl-table").freezeTable("pause");
    })
    .on("wcpt-nav-modal-off", function () {
      $(".frzTbl-table").freezeTable("unpause");
    });
})(jQuery);

// module: form mode
(function ($) {
  // redirect to shop with correct table id in url params
  $("body").on("wcpt_before_ajax_query", function (e, data) {
    var sc_attrs = wcpt_util.get_sc_attrs(data.$wcpt),
      purpose = data.purpose,
      table_id = wcpt_util.get_table_id(data.$wcpt);

    if (purpose == "filter" && sc_attrs.form_mode) {
      if (
        sc_attrs.dynamic_filters_lazy_load ||
        sc_attrs.dynamic_hide_filters ||
        sc_attrs.dynamic_recount
      ) {
        var $apply = data.$wcpt.find(".wcpt-apply");
        if ($apply.length && !$apply.hasClass("wcpt-apply--clicked")) {
          return;
        }
      }

      // replace table id in query string
      data.query = data.query
        .split(table_id + "_")
        .join(wcpt_params.shop_table_id + "_");

      // don't let lang param repeat, lang=fr,fr error
      // var i = wcpt_params.shop_url.indexOf("?lang=");
      // if (i !== -1 && query.indexOf("lang=") !== -1) {
      //   wcpt_params.shop_url = wcpt_params.shop_url.substring(0, i);
      // }

      // add query string to shop url
      data.query =
        wcpt_params.shop_url +
        (wcpt_params.shop_url.indexOf("?") == -1
          ? data.query
          : "&" + data.query.slice(1));

      // hide form on submit
      if (sc_attrs.hide_form_on_submit) {
        data.query += "&hide_form=" + table_id;
      }

      // disable device requirement
      data.query += "&" + wcpt_params.shop_table_id + "_device=";

      // redirect to shop with correct table id in url params
      window.location = data.query;

      // disable proceeding with ajax query
      data.proceed = false;
    }
  });
})(jQuery);

// module permission
// -- check if disabled
wcpt_is_module_disabled = function (module, $container) {
  var disabled_modules = $container.data("wcpt-disabled-modules");
  if (!disabled_modules) {
    return false;
  }

  var disabled = false;
  jQuery.each(disabled_modules, function (key, val) {
    if (val.module == module) {
      disabled = true;
    }
  });

  return disabled;
};

// -- disable
wcpt_disable_module = function (module, $container, source) {
  var disabled_modules = $container.data("wcpt-disabled-modules");
  if (!disabled_modules) {
    disabled_modules = [];
  }

  disabled_modules.push({
    module: module,
    source: source,
  });

  $container.data("wcpt-disabled-modules", disabled_modules);
};

// -- permit
wcpt_permit_module = function (module, $container, source) {
  var disabled_modules = $container.data("wcpt-disabled-modules");
  if (!disabled_modules) {
    disabled_modules = [];
  }

  var i = disabled_modules.length;
  while (i) {
    --i;
    if (
      disabled_modules[i].module == module &&
      disabled_modules[i].source == source
    ) {
      disabled_modules.splice(i, 1);
    }
  }

  $container.data("wcpt-disabled-modules", disabled_modules);
};

// Readable filter URLs — helpers for wcpt_util.update_url
function wcpt_readable_urls_parse_config($container) {
  var raw = $container && $container.attr("data-wcpt-readable-urls");
  if (!raw) {
    if (
      window.wcpt_readable_urls_settings &&
      window.wcpt_readable_urls_settings.enabled
    ) {
      return Object.assign({ enabled: true }, window.wcpt_readable_urls_settings);
    }
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function wcpt_readable_urls_should_write(config, table_id, current_url) {
  if (!config || !config.enabled) {
    return false;
  }
  if (config.legacy === "leave" && !window.wcpt_readable_urls_interacted) {
    var has_legacy = false;
    current_url.searchParams.forEach(function (val, key) {
      if (key.indexOf(String(table_id) + "_") === 0) {
        var suffix = key.slice(String(table_id).length + 1);
        if (
          suffix !== "device" &&
          suffix !== "sc_attrs" &&
          suffix !== "url" &&
          suffix !== "from_shop"
        ) {
          has_legacy = true;
        }
      }
    });
    if (has_legacy) {
      return false;
    }
  }
  return true;
}

function wcpt_readable_urls_keys_to_strip() {
  var keys = {
    sort: true,
    search: true,
    stock: true,
    sale: true,
    rating: true,
    price: true,
    price_min: true,
    price_max: true,
    category: true,
    tag: true,
    page: true,
    pg: true, // legacy readable pagination key
    grid: true,
  };
  jQuery(".wcpt[data-wcpt-readable-urls]").each(function () {
    var cfg = wcpt_readable_urls_parse_config(jQuery(this));
    if (!cfg) {
      return;
    }
    if (cfg.reverse) {
      Object.keys(cfg.reverse).forEach(function (k) {
        keys[k] = true;
      });
    }
    if (cfg.table_slug) {
      keys[cfg.table_slug + "_sort"] = true;
      Object.keys(keys).forEach(function (k) {
        keys[cfg.table_slug + "_" + k] = true;
      });
      // Also strip any current params that start with this slug_
      // (handled per-key below via prefix check in caller if needed)
    }
    if (cfg.aliases) {
      Object.keys(cfg.aliases).forEach(function (from) {
        keys[cfg.aliases[from]] = true;
      });
    }
  });
  // Collect slug-prefixed keys currently in the URL
  if (typeof window.location !== "undefined") {
    var url = new URL(window.location.href);
    jQuery(".wcpt[data-wcpt-readable-urls]").each(function () {
      var cfg = wcpt_readable_urls_parse_config(jQuery(this));
      if (!cfg || !cfg.table_slug) {
        return;
      }
      var prefix = cfg.table_slug + "_";
      url.searchParams.forEach(function (val, key) {
        if (key.indexOf(prefix) === 0) {
          keys[key] = true;
        }
      });
    });
  }
  return keys;
}

function wcpt_readable_urls_clean_name(raw, aliases, reserved) {
  raw = String(raw || "").toLowerCase();
  raw = raw.replace(/^pa_/, "").replace(/^product_/, "");
  if (raw === "cat") {
    raw = "category";
  }
  aliases = aliases || {};
  var candidates = [raw, "pa_" + raw, "product_" + raw];
  for (var i = 0; i < candidates.length; i++) {
    if (aliases[candidates[i]]) {
      raw = aliases[candidates[i]];
      break;
    }
  }
  if (aliases[raw]) {
    raw = aliases[raw];
  }
  raw = raw.replace(/[^a-z0-9_\-]/gi, "");
  if (!raw) {
    raw = "filter";
  }
  reserved = reserved || [];
  if (reserved.indexOf(raw) !== -1) {
    raw = "filter_" + raw;
  }
  return raw;
}

function wcpt_readable_urls_describe_suffix(suffix, config) {
  var aliases = (config && config.aliases) || {};
  var fixed = (config && config.fixed) || {
    product_cat: "category",
    availability: "stock",
    on_sale: "sale",
    rating: "rating",
    price_range: "price",
    price_range_min: "price_min",
    price_range_max: "price_max",
    paged: "page",
    grid_view: "grid",
  };
  var reserved = (config && config.reserved) || [];

  if (fixed[suffix]) {
    var pub = fixed[suffix];
    if (suffix === "product_cat" && aliases.product_cat) {
      pub = aliases.product_cat;
    }
    // Keep fixed "page" for paged; reserved escape is for other filter names.
    if (suffix !== "paged" && reserved.indexOf(pub) !== -1) {
      pub = "filter_" + pub;
    }
    var type = "value";
    if (suffix === "product_cat") {
      type = "term";
    } else if (suffix === "availability") {
      type = "stock";
    } else if (suffix === "paged") {
      type = "paged";
    } else if (suffix === "grid_view") {
      type = "passthrough";
    }
    return {
      public: pub,
      type: type,
      taxonomy: suffix === "product_cat" ? "product_cat" : null,
    };
  }

  if (suffix.indexOf("attr_") === 0) {
    var tax = suffix.slice(5);
    return {
      public: wcpt_readable_urls_clean_name(tax, aliases, reserved),
      type: "term",
      taxonomy: tax,
    };
  }
  if (suffix.indexOf("tax_") === 0) {
    var tax2 = suffix.slice(4);
    return {
      public: wcpt_readable_urls_clean_name(tax2, aliases, reserved),
      type: "term",
      taxonomy: tax2,
    };
  }
  if (suffix.indexOf("cf_") === 0) {
    var field = suffix.slice(3);
    var range_bit = "";
    var m = field.match(/^(.+)_range_(min|max)$/);
    if (m) {
      field = m[1];
      range_bit = "_" + m[2];
    } else if (field.slice(-6) === "_range") {
      field = field.slice(0, -6);
      range_bit = "_range";
    }
    var pub2 = aliases[field] || wcpt_readable_urls_clean_name(field, aliases, reserved);
    return { public: pub2 + range_bit, type: "value" };
  }
  var search_m = suffix.match(/^search_(\d+)$/);
  if (search_m) {
    var idx = parseInt(search_m[1], 10);
    var sp = idx === 1 ? "search" : "search_" + idx;
    if (aliases.search) {
      sp = idx === 1 ? aliases.search : aliases.search + "_" + idx;
    }
    if (reserved.indexOf(sp) !== -1) {
      sp = "filter_" + sp;
    }
    return { public: sp, type: "value" };
  }
  if (suffix.indexOf("range_") === 0) {
    var rk = suffix.slice(6);
    var rm = rk.match(/^(.+)_(min|max)$/);
    if (rm) {
      return {
        public:
          wcpt_readable_urls_clean_name(rm[1], aliases, reserved) + "_" + rm[2],
        type: "value",
      };
    }
    return {
      public: wcpt_readable_urls_clean_name(rk, aliases, reserved),
      type: "value",
    };
  }
  return null;
}

function wcpt_readable_urls_term_map($container) {
  var map = {};
  var table_id = $container.attr("data-wcpt-table-id");
  var $scope = $container.add(
    jQuery('.wcpt-nav-modal[data-wcpt-table-id="' + table_id + '"]'),
  );
  $scope.find("[data-wcpt-value][data-wcpt-slug]").each(function () {
    var $el = jQuery(this);
    var value = String($el.attr("data-wcpt-value") || "");
    var slug = String($el.attr("data-wcpt-slug") || "");
    if (value && slug) {
      map[value] = slug;
    }
  });
  return map;
}

function wcpt_readable_urls_stock_public(value) {
  var upper = String(value || "").toUpperCase();
  if (upper === "NOT IN") {
    return "available";
  }
  if (upper === "IN") {
    return "outofstock";
  }
  if (upper === "ALSO") {
    return "all";
  }
  return String(value || "");
}

function wcpt_readable_urls_collapse_sort(
  orderby,
  order,
  column_orderby,
  $container,
) {
  orderby = String(orderby || "");
  order = String(order || "ASC").toUpperCase();
  column_orderby = String(column_orderby || "");

  // Dropdown radios use option_N — resolve to the real orderby/order.
  if ($container && orderby.indexOf("option_") === 0) {
    var $radio = $container
      .find(
        '[data-wcpt-filter="sort_by"] input[value="' +
          orderby.replace(/"/g, "") +
          '"]',
      )
      .add(
        jQuery(
          '.wcpt-nav-modal[data-wcpt-table-id="' +
            $container.attr("data-wcpt-table-id") +
            '"] [data-wcpt-filter="sort_by"] input[value="' +
            orderby.replace(/"/g, "") +
            '"]',
        ),
      )
      .first();
    if ($radio.length) {
      var resolved = String($radio.attr("data-wcpt-orderby") || "");
      var resolved_order = String(
        $radio.attr("data-wcpt-order") || order || "ASC",
      ).toUpperCase();
      var resolved_attr = String(
        $radio.attr("data-wcpt-orderby-attribute") || "",
      );
      var resolved_tax = String(
        $radio.attr("data-wcpt-orderby-taxonomy") || "",
      );
      if (resolved === "attribute" || resolved === "attribute_num") {
        orderby = resolved_attr
          ? resolved_attr.replace(/^pa_/, "")
          : resolved;
      } else if (resolved === "taxonomy") {
        orderby = resolved_tax
          ? resolved_tax.replace(/^product_/, "")
          : resolved;
      } else if (resolved) {
        orderby = resolved;
      }
      order = resolved_order;
    }
  }

  if (orderby.indexOf("column_") === 0 && column_orderby) {
    orderby = column_orderby;
  }
  if (orderby === "price-desc") {
    return "price-desc";
  }
  if (orderby === "price" && order === "DESC") {
    return "price-desc";
  }
  if (order === "DESC" && !/-desc$/i.test(orderby)) {
    return orderby + "-desc";
  }
  return orderby;
}

function wcpt_readable_urls_use_prefix(config) {
  var mode = (config && config.prefix_mode) || "when_multiple";
  var table_count = jQuery(".wcpt[data-wcpt-table-id]").length;
  if (mode === "always") {
    return true;
  }
  if (mode === "never") {
    return table_count > 1;
  }
  return table_count > 1;
}

function wcpt_readable_urls_from_internal(new_params, $container, config) {
  var out = new URLSearchParams();
  var table_id = String(config.table_id || $container.attr("data-wcpt-table-id"));
  var prefix = table_id + "_";
  var use_prefix = wcpt_readable_urls_use_prefix(config);
  var slug_prefix = use_prefix ? String(config.table_slug || "t" + table_id) + "_" : "";
  var term_map = wcpt_readable_urls_term_map($container);
  var archive_cat = config.archive_category_ttid
    ? String(config.archive_category_ttid)
    : null;
  var grouped = {};
  var sort_parts = { orderby: null, order: null, column_orderby: null };

  new_params.forEach(function (val, key) {
    if (key.indexOf(prefix) !== 0) {
      return;
    }
    // PHP array keys arrive as 123_tax_brand[0] — strip the bracket index.
    var suffix = key.slice(prefix.length).replace(/\[\d*\]$/, "");

    if (
      suffix === "device" ||
      suffix === "sc_attrs" ||
      suffix === "url" ||
      suffix === "from_shop" ||
      suffix === "filtered"
    ) {
      return;
    }

    if (suffix === "orderby") {
      sort_parts.orderby = val;
      return;
    }
    if (suffix === "order") {
      sort_parts.order = val;
      return;
    }
    if (suffix === "column_orderby") {
      sort_parts.column_orderby = val;
      return;
    }
    if (
      suffix === "column_orderby_attribute" ||
      suffix === "column_orderby_taxonomy"
    ) {
      return;
    }

    var desc = wcpt_readable_urls_describe_suffix(suffix, config);
    if (!desc) {
      return;
    }

    var public_key = slug_prefix + desc.public;
    if (!grouped[public_key]) {
      grouped[public_key] = { type: desc.type, taxonomy: desc.taxonomy, values: [] };
    }

    if (desc.type === "paged") {
      if (String(val) === "1" || !val) {
        return;
      }
      grouped[public_key].values = [String(val)];
      return;
    }

    if (desc.type === "passthrough") {
      // Omit default/falsey grid view from the address bar
      if (val === "false" || val === "0" || val === "") {
        return;
      }
      grouped[public_key].values = [String(val)];
      return;
    }

    if (desc.type === "term") {
      if (archive_cat && desc.taxonomy === "product_cat" && String(val) === archive_cat) {
        return;
      }
      grouped[public_key].values.push(term_map[String(val)] || String(val));
    } else if (desc.type === "stock") {
      var stock_pub = wcpt_readable_urls_stock_public(val);
      // Omit default "all" from the address bar
      if (stock_pub === "all") {
        return;
      }
      grouped[public_key].values = [stock_pub];
    } else {
      grouped[public_key].values.push(String(val));
    }
  });

  // Also handle PHP-style array keys like 1880_tax_product_brand[0]
  // URLSearchParams from query string may already flatten these.

  var multi = (config && config.multi_format) || "repeat";

  Object.keys(grouped).forEach(function (public_key) {
    var entry = grouped[public_key];
    var vals = entry.values.filter(function (v) {
      return v !== "";
    });
    if (!vals.length) {
      return;
    }
    if (multi === "comma") {
      out.append(public_key, vals.join(","));
    } else {
      vals.forEach(function (v) {
        out.append(public_key, v);
      });
    }
  });

  if (config.include_sort !== false && sort_parts.orderby) {
    var sort_val = wcpt_readable_urls_collapse_sort(
      sort_parts.orderby,
      sort_parts.order,
      sort_parts.column_orderby,
      $container,
    );
    // Omit sort when it matches the table's default option
    var default_sort = config.default_sort ? String(config.default_sort) : "";
    if (sort_val && sort_val !== default_sort) {
      out.append(slug_prefix + "sort", sort_val);
    }
  }

  return out;
}

function wcpt_readable_urls_serialize(params, multi_format) {
  var bags = {};
  var order = [];
  params.forEach(function (val, key) {
    if (!bags[key]) {
      bags[key] = [];
      order.push(key);
    }
    bags[key].push(val);
  });
  var parts = [];
  order.forEach(function (key) {
    var vals = bags[key];
    if (multi_format === "comma" && vals.length > 1) {
      parts.push(
        encodeURIComponent(key) + "=" + encodeURIComponent(vals.join(",")),
      );
    } else {
      vals.forEach(function (v) {
        parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(v));
      });
    }
  });
  return parts.join("&");
}

// util functions
(function ($) {
  window.wcpt_util = {
    get_table_id: ($wcpt) => {
      return $wcpt.attr("data-wcpt-table-id");
    },

    get_current_page_number: ($wcpt) => {
      var params = wcpt_util.get_table_parsed_query($wcpt),
        table_id = wcpt_util.get_table_id($wcpt),
        sc_attrs = wcpt_util.get_sc_attrs($wcpt),
        current_page = params[`${table_id}_paged`]
          ? params[`${table_id}_paged`]
          : 1;
      current_page = parseInt(current_page, 10);

      // Archive tables: fall back to the URL when PHP missed the page query var
      // (common on the WooCommerce shop page, which paginates via `page` not `paged`).
      if (current_page <= 1 && sc_attrs._archive) {
        if (wcpt_params.permalink_structure) {
          var regex = new RegExp(
            "\\/" + wcpt_params.pagination_slug + "\\/(\\d+)",
          );
          var match = window.location.pathname.match(regex);
          if (match && match[1]) {
            current_page = parseInt(match[1], 10);
          }
        } else {
          var url_params = new URLSearchParams(window.location.search);
          if (url_params.has(wcpt_params.pagination_slug)) {
            current_page = parseInt(
              url_params.get(wcpt_params.pagination_slug),
              10,
            );
          }
        }
      }

      return current_page;
    },

    get_table_parsed_query: ($wcpt) => {
      var query_string = $wcpt.attr("data-wcpt-query-string"),
        _index = query_string.indexOf("?"),
        params =
          _index == -1
            ? {}
            : wcpt_util.parse_query_string(query_string.slice(_index + 1));

      return params;
    },

    parse_query_string: (query) => {
      // if first character is ? then remove it
      if (query.charAt(0) === "?") {
        query = query.slice(1);
      }

      var vars = query.split("&");
      var query_string = {};
      for (var i = 0; i < vars.length; i++) {
        var pair = vars[i].split("="),
          key = decodeURIComponent(pair[0]),
          value = decodeURIComponent(pair[1]);

        // If first entry with this name
        if (typeof query_string[key] === "undefined") {
          query_string[key] = value;

          // If second entry with this name
        } else if (typeof query_string[key] === "string") {
          var arr = [query_string[key], value];
          query_string[key] = arr;

          // If third or later entry with this name
        } else {
          query_string[key].push(value);
        }
      }
      return query_string;
    },

    get_sc_attrs: ($container, refresh_cache) => {
      if (!refresh_cache) {
        if ($container.data("wcpt_sc_attrs")) {
          return $container.data("wcpt_sc_attrs");
        } else {
          return {};
        }
      }

      var sc_attrs = {};
      var sc_attrs_string = $container.attr("data-wcpt-sc-attrs");
      if (sc_attrs_string && -1 == $.inArray(sc_attrs_string, ["[]", "{}"])) {
        sc_attrs = JSON.parse(sc_attrs_string);
      }
      $container.data("wcpt_sc_attrs", sc_attrs); // access sc attrs from here

      return sc_attrs;
    },

    /**
     * Shortcode attrs arrive as strings. "false" / "0" / "no" / "off" must
     * not be treated as enabled the way a bare truthy check would.
     */
    sc_attr_flag_on: (val) => {
      if (val === true || val === 1) {
        return true;
      }
      if (val === false || val === 0 || val == null || val === "") {
        return false;
      }
      var s = String(val).toLowerCase().trim();
      return s !== "false" && s !== "0" && s !== "no" && s !== "off";
    },

    /**
     * Address-bar sync. Prefer explicit url_update="true|false"; otherwise
     * fall back to legacy disable_url_update (default: enabled).
     */
    url_update_enabled: (sc_attrs) => {
      var attrs = sc_attrs || {};
      if (
        typeof attrs.url_update !== "undefined" &&
        attrs.url_update !== null &&
        attrs.url_update !== ""
      ) {
        return wcpt_util.sc_attr_flag_on(attrs.url_update);
      }
      if (
        typeof attrs.update_url !== "undefined" &&
        attrs.update_url !== null &&
        attrs.update_url !== ""
      ) {
        return wcpt_util.sc_attr_flag_on(attrs.update_url);
      }
      return !wcpt_util.sc_attr_flag_on(attrs.disable_url_update);
    },

    get_device: () => {
      // device
      var device = "laptop"; // default

      if ($(window).width() <= wcpt_params.breakpoints.phone) {
        device = "phone";
      } else if ($(window).width() <= wcpt_params.breakpoints.tablet) {
        device = "tablet";
      }

      return device;
    },

    get_uninit_rows: ($container, refresh_cache) => {
      if (!refresh_cache) {
        return $container.data("wcpt_new_rows");
      }

      var $new_rows = $container
        .find(".wcpt-row:not(.wcpt-row--init)")
        .not(".wcpt-fast-store .wcpt-row");
      $container.data("wcpt_new_rows", $new_rows); // access sc attrs from here

      return $new_rows;
    },

    run_once_on_container: ($container, init_data_flag, callback) => {
      if (!$container.data(init_data_flag)) {
        callback($container);
        $container.data(init_data_flag, true);
      }
    },

    // legacy
    do_once_on_container: ($container, init_data_flag, callback) => {
      wcpt_util.run_once_on_container($container, init_data_flag, callback);
    },

    get_freeze_table: ($container) => {
      var $freeze_table = false;
      $container.find(".frzTbl-table").each(function () {
        var $this = $(this);
        if ($this.data("freezeTable")) {
          $freeze_table = $this;
        }
      });
      return $freeze_table;
    },

    assign_even_odd_row_classes: ($table) => {
      var $rows = $(
          ".wcpt-row:not(.wcpt-child-row, .wcpt-row--category-heading):visible",
          $table,
        ),
        $child_rows = $(".wcpt-child-row", $table);

      $rows.each(function () {
        var $this = $(this);

        if ($rows.index($this) % 2) {
          $this.addClass("wcpt-even").removeClass("wcpt-odd");
        } else {
          $this.addClass("wcpt-odd").removeClass("wcpt-even");
        }
      });

      $child_rows.each(function () {
        var $this = $(this),
          $parent_row = $this.data("wcpt_parent_row");

        if ($parent_row.hasClass("wcpt-even")) {
          $this.removeClass("wcpt-odd").addClass("wcpt-even");
        } else {
          // odd
          $this.removeClass("wcpt-even").addClass("wcpt-odd");
        }
      });
    },

    update_url: (query, $container) => {
      if (typeof window.history === "undefined") {
        return;
      }

      // Get current URL and params
      const current_url = new URL(window.location.href);
      const new_params = new URLSearchParams(
        typeof query === "string" && query.charAt(0) === "?"
          ? query.substring(1)
          : query,
      );

      const table_id = wcpt_util.get_table_id($container);
      const readable_config = wcpt_readable_urls_parse_config($container);
      const use_readable =
        readable_config &&
        readable_config.enabled &&
        wcpt_readable_urls_should_write(readable_config, table_id, current_url);

      // Start fresh with current non-table params
      const final_params = new URLSearchParams();
      const strip_keys = use_readable
        ? wcpt_readable_urls_keys_to_strip()
        : null;

      // Copy over non-table related params from current URL
      current_url.searchParams.forEach((val, key) => {
        // Skip table-specific params (those with numeric prefix)
        if (/^\d+_/.test(key)) {
          return;
        }
        if (use_readable && strip_keys[key]) {
          return;
        }
        // Only add if not in new_params (legacy path) / always when readable
        if (!use_readable && new_params.has(key)) {
          return;
        }
        final_params.append(key, val);
      });

      if (use_readable) {
        const readable_params = wcpt_readable_urls_from_internal(
          new_params,
          $container,
          readable_config,
        );
        readable_params.forEach((val, key) => {
          final_params.append(key, val);
        });
      } else {
        // Add new params, filtering out unnecessary ones
        new_params.forEach((val, key) => {
          // Skip device params
          if (key.slice(-7) === "_device") {
            return;
          }

          // Skip paged=1 params
          if (key.slice(-6) === "_paged" && val === "1") {
            return;
          }

          // The Ajax request carries the shortcode payload. It is not a public URL.
          if (
            key.slice(-9) === "_sc_attrs" ||
            key === "wcpt_paginate_only" ||
            key === "wc-ajax"
          ) {
            return;
          }

          // Skip internal noise when leaving legacy alone on first paint
          if (key.slice(-9) === "_filtered" && val === "true") {
            // keep for legacy format
          }

          // Add param (will override any existing)
          final_params.append(key, val);
        });
      }

      // update pagination on archive pages
      const sc_attrs = wcpt_util.get_sc_attrs($container);

      if (sc_attrs._archive) {
        // Archive page pagination (uses WP core pagination)
        const current_page = wcpt_util.get_current_page_number($container);

        // if permalinks are like ?paged=2 then do that
        if (!wcpt_params.permalink_structure) {
          if (current_page > 1) {
            final_params.set("paged", current_page);
          } else {
            final_params.delete("paged");
          }
        } else {
          if (current_page <= 1) {
            // Remove pagination from URL
            const regex = new RegExp(
              "\\/(?:page|" + wcpt_params.pagination_slug + ")\\/\\d+",
            );
            current_url.pathname = current_url.pathname.replace(regex, "");
          } else {
            // Check if URL already has /{pagination_slug}/ in it
            if (
              current_url.pathname.includes(
                "/" + wcpt_params.pagination_slug + "/",
              )
            ) {
              // Replace existing page number
              const regex = new RegExp(
                "\\/" + wcpt_params.pagination_slug + "\\/\\d+",
              );
              current_url.pathname = current_url.pathname.replace(
                regex,
                "/" + wcpt_params.pagination_slug + "/" + current_page,
              );
            } else {
              // Add /{pagination_slug}/N to end of URL before query params
              current_url.pathname =
                current_url.pathname.replace(/\/$/, "") +
                "/" +
                wcpt_params.pagination_slug +
                "/" +
                current_page;
            }
          }
        }

        final_params.delete(`${table_id}_paged`);
        // Readable pagination uses page (archives keep /page/N/ in the path)
        final_params.delete("page");
        final_params.delete("pg"); // legacy
        var _ru = wcpt_readable_urls_parse_config($container);
        if (_ru && _ru.table_slug) {
          final_params.delete(_ru.table_slug + "_page");
          final_params.delete(_ru.table_slug + "_pg");
        }
      }

      // Update URL. Readable multi values are already joined when comma mode
      // is on, so a plain serialize keeps unrelated params untouched.
      if (use_readable) {
        current_url.search = wcpt_readable_urls_serialize(
          final_params,
          "repeat",
        );
      } else {
        current_url.search = final_params.toString();
      }

      var data = {
        url: current_url.href,
        $container: $container,
        proceed: true,
      };

      $("body").trigger("wcpt_update_url", data);

      if (data.proceed) {
        window.history.replaceState({}, "", data.url);
      }
    },

    remove_param_from_url: (param) => {
      if (
        param &&
        typeof window.history !== "undefined" &&
        window.location.search
      ) {
        var url_object = new URL(window.location);
        url_object.searchParams.delete(param);
        history.replaceState({}, "", url_object.href);
      }
    },

    get_encrypted_attrs: ($container) => {
      const encrypted_attrs = {};
      $container.each(function () {
        $.each(this.attributes, function () {
          if (this.specified && this.name.startsWith("data-wcpt-encrypted-")) {
            encrypted_attrs[this.name] = this.value;
          }
        });
      });
      return encrypted_attrs;
    },

    infinite_scroll_enabled: ($container) => {
      var sc_attrs = wcpt_util.get_sc_attrs($container);
      var device = wcpt_util.get_device($container);
      return sc_attrs[device + "_infinite_scroll"];
    },

    merge_variable_switch_cf_from_response: (response, table_id) => {
      if (!response || !table_id) {
        return;
      }

      var varName = "wcpt_" + table_id + "_variable_switch_cf",
        prefix = "var " + varName + " = ",
        text = typeof response === "string" ? response : "",
        idx = text.indexOf(prefix),
        jsonStr,
        newData;

      if (idx === -1) {
        return;
      }

      jsonStr = text.substring(idx + prefix.length).trim();

      if (jsonStr.charAt(jsonStr.length - 1) === ";") {
        jsonStr = jsonStr.slice(0, -1).trim();
      }

      idx = jsonStr.indexOf("</script>");
      if (idx !== -1) {
        jsonStr = jsonStr.substring(0, idx).trim();
        if (jsonStr.charAt(jsonStr.length - 1) === ";") {
          jsonStr = jsonStr.slice(0, -1).trim();
        }
      }

      try {
        newData = JSON.parse(jsonStr);
      } catch (e) {
        return;
      }

      if (!newData || typeof newData !== "object") {
        return;
      }

      if (typeof window[varName] === "undefined") {
        window[varName] = newData;
        return;
      }

      $.each(newData, function (element_id, product_vals) {
        if (
          typeof window[varName][element_id] === "undefined" ||
          window[varName][element_id] === null
        ) {
          window[varName][element_id] = product_vals;
        } else if (product_vals && typeof product_vals === "object") {
          $.extend(window[varName][element_id], product_vals);
        }
      });
    },

    // Merge price / availability <script type="text/template"> nodes from an
    // AJAX response into the live table. Needed for paginate-only swaps and
    // infinite scroll, which only append rows and would otherwise leave
    // variable-switch price resets without a template (blank prices).
    merge_variable_switch_templates_from_response: ($source, $container) => {
      if (!$source || !$source.length || !$container || !$container.length) {
        return;
      }

      var $target_scope = $container.find(".wcpt-nav-main").first();
      if (!$target_scope.length) {
        $target_scope = $container;
      }

      $source
        .find(
          "script[data-wcpt-price-type], script[data-wcpt-availability-message]",
        )
        .addBack(
          "script[data-wcpt-price-type], script[data-wcpt-availability-message]",
        )
        .each(function () {
          var $tpl = $(this),
            element_id = $tpl.attr("data-wcpt-element-id"),
            price_type = $tpl.attr("data-wcpt-price-type"),
            availability_message = $tpl.attr("data-wcpt-availability-message"),
            selector;

          if (!element_id) {
            return;
          }

          if (price_type) {
            selector =
              'script[data-wcpt-element-id="' +
              element_id +
              '"][data-wcpt-price-type="' +
              price_type +
              '"]';
          } else if (availability_message) {
            selector =
              'script[data-wcpt-element-id="' +
              element_id +
              '"][data-wcpt-availability-message="' +
              availability_message +
              '"]';
          } else {
            return;
          }

          if (!$container.find(selector).length) {
            $target_scope.append($tpl.clone());
          }
        });
    },

    format_price_figure: (price) => {
      price = parseFloat(price);

      // remove decimal if it is unnecessary ie .00
      if (price !== parseInt(price)) {
        price = parseFloat(price).toFixed(wcpt_params.price_decimals);
      } else {
        price = parseInt(price);
      }

      // decimal separator
      price = (price + "").replace(".", wcpt_params.price_decimal_separator);

      // thousands separator
      var decimal_split = price.split(wcpt_params.price_decimal_separator);
      ((non_decimal = decimal_split[0].toString()),
        (decimal = decimal_split[1]));

      if (non_decimal.length > 3) {
        formatted_non_decimal =
          non_decimal.slice(0, -3) +
          wcpt_params.price_thousand_separator +
          non_decimal.slice(-3);
        price =
          formatted_non_decimal +
          (decimal ? wcpt_params.price_decimal_separator + decimal : "");
      }

      return price;
    },

    reload_table: ($container) => {
      var $wcpt = $container.hasClass("wcpt")
        ? $container
        : $container.closest(".wcpt");
      if (!$wcpt.length) return;
      var table_id = $wcpt.attr("data-wcpt-table-id");
      // Clear cache for this table so reload fetches fresh data
      if (window.wcpt_cache && window.wcpt_cache.data) {
        $.each(window.wcpt_cache.data, function (key) {
          if (
            key.indexOf("?" + table_id + "_") !== -1 ||
            key.indexOf("&" + table_id + "_") !== -1
          ) {
            delete window.wcpt_cache.data[key];
          }
        });
      }
      // Reload with all current parameters (same as refresh_table flow)
      window.wcpt_attempt_ajax($wcpt, "", true, "refresh_table");
    },
  };
})(jQuery);

// Create a new event called wcptPressing
(function ($) {
  const holdDelay = 300;
  const moveThreshold = 10;
  const holdingInterval = 100;
  const activeHolds = new Map();
  let currentMouseTarget = null; // Track the element where mousedown started

  // Helper function to handle hold start
  function startHold(element, holdData) {
    const holdTimer = setTimeout(() => {
      const hold = activeHolds.get(holdData.target);
      if (hold) {
        element.trigger("wcptTouchHoldStart");
        hold.hasStarted = true;

        const holdingTimer = setInterval(() => {
          if (hold.hasStarted) {
            element.trigger("wcptPressing");
          }
        }, holdingInterval);
        hold.holdingTimer = holdingTimer;
      }
    }, holdDelay);

    activeHolds.set(holdData.target, {
      element,
      holdTimer,
      holdingTimer: null,
      startY: holdData.startY,
      hasStarted: false,
    });
  }

  // Helper function to handle hold end
  function endHold(target) {
    const hold = activeHolds.get(target);
    if (hold) {
      clearTimeout(hold.holdTimer);
      clearInterval(hold.holdingTimer);
      if (hold.hasStarted) {
        hold.element.trigger("wcptTouchHoldStop");
      }
      activeHolds.delete(target);
    }
  }

  // Touch Events
  $(document).on("touchstart", function (e) {
    const element = $(e.target);
    startHold(element, {
      target: e.target,
      startY: e.originalEvent.touches[0].clientY,
    });
  });

  $(document).on("touchmove", function (e) {
    const touch = e.originalEvent.touches[0];
    const hold = activeHolds.get(e.target);

    if (hold) {
      const moveY = Math.abs(touch.clientY - hold.startY);
      if (moveY > moveThreshold) {
        endHold(e.target);
      }
    }
  });

  $(document).on("touchend touchcancel", function (e) {
    endHold(e.target);
  });

  // Mouse Events
  $(document).on("mousedown", function (e) {
    currentMouseTarget = e.target; // Store the initial target
    const element = $(currentMouseTarget);
    startHold(element, {
      target: currentMouseTarget,
      startY: e.clientY,
    });
  });

  $(document).on("mousemove", function (e) {
    if (currentMouseTarget) {
      // Only check if we have an active mousedown
      const hold = activeHolds.get(currentMouseTarget);
      if (hold) {
        const moveY = Math.abs(e.clientY - hold.startY);
        if (moveY > moveThreshold) {
          endHold(currentMouseTarget);
          currentMouseTarget = null;
        }
      }
    }
  });

  $(document).on("mouseup", function (e) {
    if (currentMouseTarget) {
      endHold(currentMouseTarget);
      currentMouseTarget = null;
    }
  });

  // Handle cases where mouse leaves the document
  $(document).on("mouseleave", function (e) {
    if (currentMouseTarget) {
      endHold(currentMouseTarget);
      currentMouseTarget = null;
    }
  });
})(jQuery);

// woocommerce mini-cart block integration with MutationObserver
(function ($) {
  // Set up MutationObserver to watch for changes to data-cart-totals
  const miniCartElement = document.querySelector(".wc-block-mini-cart");

  if (miniCartElement) {
    // Keep track of the previous cart totals to detect actual changes
    let previousCartTotals = miniCartElement.getAttribute("data-cart-totals");

    // Create a new observer
    const observer = new MutationObserver(function (mutations) {
      mutations.forEach(function (mutation) {
        if (
          mutation.type === "attributes" &&
          mutation.attributeName === "data-cart-totals"
        ) {
          const newCartTotals =
            miniCartElement.getAttribute("data-cart-totals");

          // Only run wcpt_cart if the data-cart-totals value has changed
          if (newCartTotals !== previousCartTotals) {
            previousCartTotals = newCartTotals;
            if (typeof wcpt_cart === "function") {
              wcpt_cart();
            }
          }
        }
      });
    });

    // Start observing the mini cart element for attribute changes
    observer.observe(miniCartElement, {
      attributes: true,
      attributeFilter: ["data-cart-totals"], // Only watch the data-cart-totals attribute
    });
  }

  function refreshCartStore() {
    if (window.wp && window.wp.data) {
      // Option 1: Invalidate the cart store's resolution cache and force a refresh
      const cartStore = window.wp.data.dispatch("wc/store/cart");
      if (cartStore) {
        // First invalidate any cached data
        if (cartStore.invalidateResolutionForStore) {
          cartStore.invalidateResolutionForStore();
        }

        // Force a refresh by requesting cart data again
        window.wp.data.select("wc/store/cart").getCartData(true); // true forces bypass of cache

        return true;
      }

      // Option 2: Alternative approach using resolveSelect if the above doesn't work
      const resolver =
        window.wp.data &&
        window.wp.data.controls &&
        window.wp.data.controls.resolveSelect;
      if (resolver) {
        resolver("wc/store/cart", "getCartData", [true]); // Force refresh
        return true;
      }
    }
  }

  $(document).on("wcpt_cart", function (e, data) {
    const wp = window.wp;
    if (!wp || !wp.data) return;

    const cartStore = wp.data.select("wc/store/cart");
    if (!cartStore || !cartStore.getCartData) return;

    const cartData = cartStore.getCartData();
    if (!cartData || !cartData.items) return;

    const totalQuantity = cartData.items.reduce((total, item) => {
      return total + (item.quantity || 0);
    }, 0);

    if (data.cart_quantity != totalQuantity) {
      refreshCartStore();
    }
  });

  // window.wcptRefreshMiniCart = refreshMiniCart;
})(jQuery);

// WP MediaElementJS audio player playing HTML class for WCPT tables
(function ($) {
  // Handle audio player initialization after WCPT content loads
  $("body").on("wcpt_after_every_load", ".wcpt", function () {
    var $new_rows = wcpt_util.get_uninit_rows($(this), true);

    // Find all audio players in the newly loaded rows
    var $mejs_players = $new_rows.find(".wcpt-audio-player .mejs-container");
    // Initialize each audio player
    initMejsPlayers($mejs_players);
  });

  // Helper function to initialize audio players
  function initMejsPlayers($mejs_players) {
    $mejs_players.each(function () {
      var $player = $(this);
      var playingClass = "wcpt-mejs-playing";

      // Get the native media element
      var mediaElement = $player.find("audio")[0];

      // For existing MediaElement.js instances
      if (mediaElement.player) {
        attachMediaEvents(mediaElement, $player, playingClass);
      }
      // For players that haven't been initialized yet
      else {
        // Wait for MediaElement to initialize
        $(document).on("MEJSready", function (e, mejsObj) {
          // Check if this is our audio element
          if (mejsObj && mejsObj.media === mediaElement) {
            attachMediaEvents(mediaElement, $player, playingClass);
          }
        });

        // Fallback to native media events
        attachMediaEvents(mediaElement, $player, playingClass);
      }
    });
  }

  // Helper function to attach media event handlers
  function attachMediaEvents(mediaElement, $player, playingClass) {
    if (!mediaElement || !$player.length) return;

    // Add event listeners
    mediaElement.addEventListener("play", handlePlay);
    mediaElement.addEventListener("pause", handlePause);
    mediaElement.addEventListener("ended", handleEnded);

    // Named event handlers so we can remove them if needed
    function handlePlay() {
      $player.addClass(playingClass);
    }

    function handlePause() {
      $player.removeClass(playingClass);
    }

    function handleEnded() {
      $player.removeClass(playingClass);
    }
  }
})(jQuery);

// module: apply / reset navigation buttons
(function ($) {
  // apply button
  // -- trigger change
  $("body").on("click", ".wcpt-apply", function () {
    var $this = $(this);
    $this.addClass("wcpt-apply--clicked");
    $(this).trigger("change");
  });
  // -- stop navigation if change came from anything else
  $("body").on("wcpt_after_navigation_change", ".wcpt", function (e, data) {
    var $container = $(this),
      sc_attrs = wcpt_util.get_sc_attrs($container),
      $apply = $(".wcpt-apply", $container);

    if (!$apply.length) {
      return;
    }

    // don't interrup:
    // -- form mode with adaptive filters
    if (
      sc_attrs.form_mode &&
      (sc_attrs.dynamic_filters_lazy_load ||
        sc_attrs.dynamic_hide_filters ||
        sc_attrs.dynamic_recount)
    ) {
      return;
    }
    // -- inputs marked for immediate filter
    if (
      $(data.event.target).closest('[data-wcpt-nav-apply-immediately="true"]')
        .length
    ) {
      return;
    }

    if (!$container.find(".wcpt-apply--clicked").length) {
      data.proceed = false;
    }
  });
})(jQuery);

// module: dynamic filters
(function ($) {
  /**
   * After dynamic_hide_filters hides empty filters/options, collapse any
   * navigation rows (header filter-row or sidebar item-row) that no longer
   * have anything visible in them.
   *
   * @param {string|jQuery} scope table container / nav modal / selector
   */
  function hide_empty_nav_rows_after_dynamic_filters(scope) {
    var $scope = scope && scope.jquery ? scope : $(scope || document);
    if (!$scope.length) {
      return;
    }

    var keeper_selector =
      ".wcpt-filter, .wcpt-search-wrapper, .wcpt-result-count, .wcpt-clear-filters-wrapper, .wcpt-csv-download, .wcpt-download-csv, .wcpt-reveal-sidebar, .wcpt-text, .wcpt-html, .wcpt-button, .wcpt-tooltip, .wcpt-apply";

    var nested_keeper_ancestor =
      ".wcpt-filter, .wcpt-search-wrapper, .wcpt-clear-filters-wrapper, .wcpt-button, .wcpt-tooltip, .wcpt-csv-download, .wcpt-download-csv, .wcpt-reveal-sidebar, .wcpt-apply";

    // Nested item-rows first, then header filter-rows
    var row_selectors = [
      ".wcpt-filter-column > .wcpt-item-row",
      ".wcpt-left-sidebar > .wcpt-item-row",
      ".wcpt-nav-modal .wcpt-left-sidebar > .wcpt-item-row",
      ".wcpt-filter-row",
    ];

    $scope
      .find(row_selectors.join(", "))
      .addBack()
      .filter(row_selectors.join(", "))
      .removeClass("wcpt-hide wcpt-hide--dynamic-filter-empty")
      .each(function () {
        var $row = $(this),
          $keepers = $row.find(keeper_selector).filter(function () {
            return !$(this).parentsUntil($row, nested_keeper_ancestor).length;
          });

        if (!$keepers.length) {
          return;
        }

        var any_visible = $keepers.filter(function () {
          return $(this).is(":visible");
        }).length;

        if (!any_visible) {
          $row.addClass("wcpt-hide wcpt-hide--dynamic-filter-empty");
        }
      });

    if (typeof wcpt_refresh_nav_filter_show_more === "function") {
      wcpt_refresh_nav_filter_show_more($scope);
    }
  }

  window.wcpt_hide_empty_nav_rows_after_dynamic_filters =
    hide_empty_nav_rows_after_dynamic_filters;

  if (window.wcpt_util) {
    window.wcpt_util.hide_empty_nav_rows_after_dynamic_filters =
      hide_empty_nav_rows_after_dynamic_filters;
  }

  // filters lazy load
  $("body").on("wcpt_after_every_load", ".wcpt", function () {
    var $container = $(this),
      sc_attrs = wcpt_util.get_sc_attrs($container),
      last_ajax_purpose = $container.data("wcpt_last_ajax_purpose");

    // check for shortcode attrs
    if (
      last_ajax_purpose === "paginate" ||
      !sc_attrs.dynamic_filters_lazy_load ||
      (!sc_attrs.dynamic_recount && !sc_attrs.dynamic_hide_filters)
    ) {
      return;
    }

    var encrypted_cache = $container.attr(
      "data-wcpt-encrypted-dynamic-filters-lazy-load-cache",
    );

    $.ajax({
      url: wcpt_params.wc_ajax_url.replace(
        "%%endpoint%%",
        "wcpt__dynamic_filter__lazy_load",
      ),
      method: "POST",
      data: {
        wcpt_dynamic_filter_encrypted_cache: encrypted_cache,
      },
      success: function (result) {
        var result = JSON.parse(result);

        // append style and script
        $(result.style + result.script).appendTo($container);

        var $filters = $(".wcpt-filter", $container);

        var target_filters = [
          "category",
          "attribute",
          "availability",
          "on_sale",
          "taxonomy",
        ];

        if ($container.data("wcpt_sc_attrs").dynamic_recount) {
          $filters.each(function () {
            var $filter = $(this),
              filter_type = $filter.attr("data-wcpt-filter");
            if (!target_filters.includes(filter_type)) return true;

            var taxonomy = false;
            if (["taxonomy", "attribute"].includes(filter_type)) {
              taxonomy = $filter.attr("data-wcpt-taxonomy");
            }

            result.options.forEach(function (option) {
              if (option.filter !== filter_type) return;
              if (taxonomy && option.taxonomy !== taxonomy) return;

              var $option = $(
                '[data-wcpt-value="' + option.value + '"]',
                $filter,
              );
              if (!$option.length) return;

              var count =
                  '<span class="wcpt-count">(' + option.count + ")</span>",
                $label = $(
                  'label[data-wcpt-value="' + option.value + '"]',
                  $filter,
                ),
                $icon = $label.children(".wcpt-icon"),
                $prev_count = $(".wcpt-count", $label);

              $prev_count.remove(); // in case duplicate taxonomy filter is printed

              if ($icon.length) {
                $icon.before(count);
              } else {
                $label.append(count);
              }
            });
          });
        }

        $filters.removeClass("wcpt--dynamic-filters--loading-filter");

        hide_empty_nav_rows_after_dynamic_filters(
          $container.add(
            '.wcpt-nav-modal[data-wcpt-table-id="' +
              wcpt_util.get_table_id($container) +
              '"]',
          ),
        );
      },
    });
  });
})(jQuery);

// module: connect with archive search
(function ($) {
  $("body").on("wcpt_before_ajax_query", function (e, data) {
    var $archive_search = data.$wcpt.find(
      ".wcpt-search--connect-with-archive input[type='search']",
    );

    if ($archive_search.length) {
      var current_keyword = $archive_search.val().trim();
      var previous_keyword = wcpt_util.get_sc_attrs(data.$wcpt)._search;

      if (current_keyword !== previous_keyword) {
        // redirect to archive search
        window.location.href =
          wcpt_params.shop_url + "?s=" + current_keyword + "&post_type=product";
        data.proceed = false;
      } else {
        var search_param_name = $archive_search.attr("name");
        var regex = new RegExp(search_param_name + "=[^&]*");
        data.query = data.query.replace(regex, "");
      }
    }
  });
})(jQuery);

// module: column stacking
(function ($) {
  // Remove all stacking markers and stacked values before reapplying
  function reset_column_stacking($container) {
    $container.find(".wcpt-cell-val--stacked").remove();
    $container
      .find(".wcpt-cell--stacking,.wcpt-stack--hide")
      .removeClass("wcpt-cell--stacking wcpt-stack--hide");
  }

  function get_stacking_params($container) {
    var device = wcpt_util.get_device();
    var last_device = $container.data("wcpt-stacking-last-device");
    var device_changed = last_device !== device;
    $container.data("wcpt-stacking-last-device", device);

    var sc_attrs = wcpt_util.get_sc_attrs($container);
    var stacking_params = sc_attrs[device + "_stack_columns"];
    return {
      // Fast filters inserts rows after the first stack. Those rows still
      // need stacking; rows already stacked are left alone so a selected
      // variation is not cloned away.
      reset: device_changed,
      params: stacking_params
        ? stacking_params.split("|").map(function (name) {
            return name.trim();
          })
        : [],
    };
  }

  function stack_columns($container, stacking_params, reset) {
    if (reset) {
      reset_column_stacking($container);
    }
    if (!stacking_params.length) return;

    // Get the name of the first column, so we can skip hiding its heading
    var $headingRow = $container.find(".wcpt-heading-row");
    var $headingThs = $headingRow.children("th.wcpt-heading");
    var firstColName = (
      $headingThs.eq(0).attr("data-wcpt-column-name") || ""
    ).trim();

    // Hide the heading if it's a stacking column, except for the first column
    $headingThs.each(function (i) {
      var $th = $(this);
      var colName = ($th.attr("data-wcpt-column-name") || "").trim();
      // Do not hide heading if it's the first column, even if stacking includes it
      if (colName === firstColName) {
        return; // skip hiding the first heading
      }
      if (stacking_params.indexOf(colName) !== -1) {
        $th.addClass("wcpt-heading--stacking wcpt-stack--hide");
      }
    });

    // For each row, merge stacked columns into previous column
    $container.find(".wcpt-row").each(function () {
      var $row = $(this);
      if (!reset && $row.children("td.wcpt-stack--hide").length) {
        return;
      }
      var $cells = $row.children("td.wcpt-cell");
      // If stacking on the first column, just skip: don't stack or hide it
      for (var idx = $cells.length - 1; idx > 0; idx--) {
        var $cell = $($cells[idx]);
        var $prevCell = $($cells[idx - 1]);
        var colName = ($cell.attr("data-wcpt-column-name") || "").trim();

        // Do not apply stacking if this is the first column (idx==0 is never reached by this loop)
        if (colName === firstColName) {
          continue; // skip stacking and hiding for first column
        }

        if (stacking_params.indexOf(colName) !== -1) {
          $cell.addClass("wcpt-cell--stacking wcpt-stack--hide");
          // Clone contents to move
          var $val = $cell.children(".wcpt-cell-val").first();
          if ($val.length && $prevCell.length) {
            // Create new stacked container and append the content (prevent duplicate IDs, avoid events)
            var $stackedDiv = $(
              "<div class='wcpt-cell-val wcpt-cell-val--stacked'></div>",
            );
            $stackedDiv.append($val.contents().clone(true, true));
            // Append to previous cell's .wcpt-cell-val
            var $prevVal = $prevCell.children(".wcpt-cell-val").first();
            if ($prevVal.length) {
              $prevVal.append($stackedDiv);
            }
          }
        }
      }
    });
  }

  // On layout called, apply stacking
  $(document).on("wcpt_layout", ".wcpt", function (e, data) {
    var $wcpt = $(this);
    var stacking = get_stacking_params($wcpt);
    if (!stacking) return;
    stack_columns($wcpt, stacking.params, stacking.reset);
  });
})(jQuery);

//module: list layout
(function ($) {
  $(document).on("wcpt_layout", ".wcpt", function () {
    var $container = $(this);

    if (!$container.hasClass("wcpt-list-view")) {
      return;
    }

    var table_id = wcpt_util.get_table_id($container),
      $table = $container.find(".wcpt-table"),
      $first_row = $table.find(
        "tbody tr:not(.wcpt-row--category-heading):first",
      ),
      css = "";

    if (!$table.length) {
      return;
    }

    // remove existing css first
    $container.find("style.wcpt-list-view-column-widths").remove();

    // revert list to tabel mode to get dimensions
    $container.addClass("wcpt-list-view--calc");

    // Hidden stacked columns measure as 0. Ignore them, otherwise every
    // later row inherits width: 0% and its contents spill out of the card.
    var $measured_cells = $first_row.find("td").filter(function () {
      return !$(this).hasClass("wcpt-stack--hide");
    });
    var total_width = 0;
    $measured_cells.each(function () {
      total_width += $(this).outerWidth();
    });
    if (!total_width) {
      total_width = $first_row.outerWidth() || 1;
    }

    // get widths and vertical/horizontal alignment from first row cells
    $first_row.find("td").each(function () {
      if ($(this).hasClass("wcpt-stack--hide")) {
        return;
      }
      var index = $(this).index();
      var width = ($(this).outerWidth() / total_width) * 100;
      var verticalAlign = $(this).css("vertical-align") || "middle";
      var textAlign = $(this).css("text-align");

      var alignCSS = "";
      // vertical alignment
      if (verticalAlign === "top") {
        alignCSS = "justify-content: flex-start;";
      } else if (verticalAlign === "bottom") {
        alignCSS = "justify-content: flex-end;";
      } else {
        alignCSS = "justify-content: center;";
      }

      // // horizontal alignment
      // if (textAlign === "left") {
      //   alignCSS += " justify-content: flex-start;";
      // } else if (textAlign === "right") {
      //   alignCSS += " justify-content: flex-end;";
      // } else if (textAlign === "center") {
      //   alignCSS += " justify-content: center;";
      // }

      css +=
        "#wcpt-" +
        table_id +
        ".wcpt-list-view :is(.wcpt-row, .wcpt-heading-row):not(.wcpt-row--category-heading) :is(.wcpt-cell, .wcpt-heading):nth-child(" +
        (index + 1) +
        ") { width: " +
        width.toFixed(2) +
        "% !important; " +
        alignCSS +
        " }\n";
    });

    // get border spacing between rows
    var border_spacing = parseInt($table.css("border-spacing").split(" ")[1]);
    css +=
      "#wcpt-" +
      table_id +
      ".wcpt-list-view :is(.wcpt-row:not(:last-child), .wcpt-heading-row) { margin-bottom: " +
      border_spacing +
      "px; }\n";

    // add new css
    var $style = $('<style class="wcpt-list-view-column-widths"></style>');
    $container.append($style);
    $style.html(css);

    $container.removeClass("wcpt-list-view--calc");
  });
})(jQuery);

// module: input height & width match with add to cart button
(function ($) {
  // range submit button height match
  $("body").on("wcpt_after_every_load", ".wcpt", function () {
    const $container = $(this),
      $range_submit_button = $container.find(
        ".wcpt-range-submit-button, .wcpt-date-picker-submit-button",
      );

    $range_submit_button.each(function () {
      const $button = $(this);
      const height = $button.siblings(".wcpt-range-input-min").outerHeight();
      $button.outerHeight(height);
    });
  });

  // quantity element size match with cart button
  function wcpt_measure_cart_button($button, $container) {
    if (!$button || !$button.length) {
      return null;
    }

    // A button in a child-row column is in the DOM, but its parent cell and
    // the closed child row are display:none, so outerHeight/Width are 0.
    if ($button.is(":visible")) {
      var visibleHeight = $button.outerHeight();
      var visibleWidth = $button.outerWidth();

      if (visibleHeight > 0 || visibleWidth > 0) {
        return {
          height: visibleHeight,
          width: visibleWidth,
        };
      }
    }

    var display = $button.css("display");
    if (!display || display === "none") {
      display = "inline-flex";
    }

    var $host = $(
      '<div class="wcpt-table wcpt-cart-button-measure-host" aria-hidden="true"></div>',
    ).css({
      position: "absolute",
      left: "-9999px",
      top: 0,
      display: "block",
      width: "auto",
      height: "auto",
      overflow: "hidden",
      visibility: "hidden",
      pointerEvents: "none",
    });

    $container.append($host);
    var $clone = $button.clone().css({
      display: display,
      visibility: "hidden",
      position: "static",
    });
    $host.append($clone);

    var size = {
      height: $clone.outerHeight(),
      width: $clone.outerWidth(),
    };
    $host.remove();

    if (!(size.height > 0) && !(size.width > 0)) {
      return null;
    }

    return size;
  }

  function wcpt_match_quantity_to_cart_button($container) {
    $container.find(".wcpt-row").each(function () {
      var $row = $(this),
        $quantity_elements = $row.find(
          ".wcpt-quantity.wcpt-cart-button-height-match, .wcpt-quantity.wcpt-cart-button-width-match",
        );

      if (!$quantity_elements.length) {
        return;
      }

      // The button may live in the parent row while the quantity was moved
      // into the child row, or the other way around.
      var $product_rows = $row;
      if ($row.hasClass("wcpt-child-row")) {
        var $parent = $row.prev(".wcpt-row");
        if ($parent.length) {
          $product_rows = $product_rows.add($parent);
        }
      } else {
        var $child = $row.next(".wcpt-child-row");
        if ($child.length) {
          $product_rows = $product_rows.add($child);
        }
      }

      var $cart_button = $product_rows
        .find(".wcpt-button[data-wcpt-link-code*='cart']:visible")
        .first();

      if (!$cart_button.length) {
        $cart_button = $product_rows
          .find(".wcpt-button[data-wcpt-link-code*='cart']")
          .first();
      }

      var size = wcpt_measure_cart_button($cart_button, $container);
      if (!size) {
        return;
      }

      $quantity_elements.each(function () {
        var $quantity = $(this);
        if (
          $quantity.hasClass("wcpt-cart-button-height-match") &&
          size.height > 0
        ) {
          $quantity.outerHeight(size.height);
          $quantity.find("select").outerHeight(size.height);
        }
        if (
          $quantity.hasClass("wcpt-cart-button-width-match") &&
          size.width > 0
        ) {
          $quantity
            .outerWidth(size.width)
            .css("box-sizing", "border-box !important");
          $quantity.find("select").outerWidth(size.width);
        }
      });
    });
  }

  $("body").on("wcpt_layout wcpt_child_row_revealed", ".wcpt", function () {
    wcpt_match_quantity_to_cart_button($(this));
  });
})(jQuery);

// module: search option above filter menu
(function ($) {
  $("body").on("wcpt_layout", ".wcpt", function () {
    var $this = $(this),
      $nav_dropdown = $(".wcpt-dropdown.wcpt-filter", $this);

    $nav_dropdown.each(function () {
      var $this = $(this),
        $menu = $(".wcpt-dropdown-menu", $this);

      if (
        $this.hasClass("wcpt-filter--search-filter-options-enabled") &&
        !$(".wcpt-search-filter-options", $this).length
      ) {
        var placeholder = $this.attr(
          "data-wcpt-search-filter-options-placeholder",
        );

        $menu.prepend(
          '<input type="search" class="wcpt-search-filter-options" placeholder="' +
            placeholder +
            '" />',
        );

        $menu.css("max-height", "none");

        $(".wcpt-search-filter-options", $menu)
          .nextAll()
          .wrapAll(
            $(
              '<div class="wcpt-search-filter-option-set" style="max-height: ' +
                $menu.css("max-height") +
                ';"></div>',
            ),
          );
      }

      // Always set max-height for option set
      var $optionSet = $(".wcpt-search-filter-option-set", $menu);
      if ($optionSet.length) {
        $menu.css("max-height", "");
        $optionSet.css("max-height", $menu.css("max-height"));
        $menu.css("max-height", "none");
      }
    });

    // Search wrapping runs above. Re-apply the limit so it counts options
    // inside .wcpt-search-filter-option-set and keeps the button after them.
    if (typeof wcpt_refresh_nav_filter_show_more === "function") {
      wcpt_refresh_nav_filter_show_more($this);
    }
  });
})(jQuery);

// module: auto select products - add to cart checkbox
(function ($) {
  $("body").on("wcpt_after_every_load", ".wcpt", function () {
    const $container = $(this),
      sc_attrs = wcpt_util.get_sc_attrs($container);

    if (!sc_attrs.auto_select_products) {
      return;
    }

    const $checkbox = $container.find(".wcpt-cart-checkbox");

    $checkbox.prop("checked", true).trigger("change");
  });
})(jQuery);

// module: pagination
(function ($) {
  // infinite scroll remove pagination archive slug & table param
  $("body").on("wcpt_update_url", function (e, data) {
    var $container = data.$container,
      table_id = wcpt_util.get_table_id($container),
      sc_attrs = wcpt_util.get_sc_attrs($container),
      page_param_key = table_id + "_paged",
      pagination_slug = wcpt_params.pagination_slug;

    if (!wcpt_util.infinite_scroll_enabled($container)) {
      return;
    }

    // Get current URL
    var current_url = new URL(data.url);
    var pathname = current_url.pathname;
    var search = current_url.search;

    // Remove any pagination slug from URL
    if (sc_attrs && sc_attrs._archive) {
      // Remove WP core pagination slug from pathname
      pathname = pathname.replace(
        new RegExp("/" + pagination_slug + "/\\d+/?"),
        "/",
      );

      // Remove WP core pagination param from search
      search = search.replace(
        new RegExp("[?&]" + pagination_slug + "=\\d+"),
        "",
      );
    }

    // Remove custom pagination from search
    search = search.replace(new RegExp("[?&]" + page_param_key + "=\\d+"), "");

    data.url = pathname + search;
  });

  // reset pagination when ajax is disabled
  $("body").on("wcpt_before_nav_redirect", function (e, data) {
    if (data.purpose !== "paginate") {
      // If not paginating, need to reset to page 1
      var $container = data.$container,
        table_id = wcpt_util.get_table_id($container),
        sc_attrs = wcpt_util.get_sc_attrs($container),
        page_param_key = table_id + "_paged",
        pagination_slug = wcpt_params.pagination_slug;

      // Remove any pagination slug from base_url
      if (sc_attrs._archive) {
        // Remove WP core pagination slug
        data.base_url = data.base_url.replace(
          new RegExp("/" + pagination_slug + "/\\d+/?"),
          "/",
        );
        // Remove WP core pagination param
        data.query = data.query.replace(
          new RegExp("[?&]" + pagination_slug + "=\\d+"),
          "",
        );
      }

      // Remove custom pagination
      data.query = data.query.replace(
        new RegExp("[?&]" + page_param_key + "=\\d+"),
        "",
      );
    }
  });

  // apply pagination - ajax disabled / enabled / archive
  $("body").on(
    "click",
    ".wcpt-pagination .page-numbers:not(.dots):not(.current)",
    function (e) {
      e.preventDefault();
      var $this = $(this),
        $container = $this.closest(".wcpt"),
        table_id = wcpt_util.get_table_id($container),
        page_param_key = table_id + "_paged",
        sc_attrs = wcpt_util.get_sc_attrs($container),
        url = $this.attr("href"),
        pagination_slug = wcpt_params.pagination_slug, // 'page' or 'paged'
        page = 1, // Default to page 1
        query = "",
        append = true;

      if (sc_attrs._archive) {
        if (sc_attrs.disable_ajax) {
          window.location.href = url;
          return;
        }

        // Archive page pagination (uses WP core pagination) unless table delivered over AJAX
        if (wcpt_params.permalink_structure) {
          // Pretty permalinks: /shop/page/2/
          var regex = new RegExp("/" + pagination_slug + "/(\\d+)");
          var match = url.match(regex);
          if (match && match[1]) {
            page = parseInt(match[1], 10);
          }
        } else {
          // Plain permalinks: /?paged=2
          var index = url.indexOf("?");
          var params =
            index === -1
              ? false
              : wcpt_util.parse_query_string(url.slice(index + 1));
          if (params && params[pagination_slug]) {
            page = parseInt(params[pagination_slug], 10);
          }
        }
      }

      if (!sc_attrs._archive || page == 1) {
        // Standard table pagination - uses custom query var like /?123_paged=2
        var index = url.indexOf("?");
        var params =
          index === -1
            ? false
            : wcpt_util.parse_query_string(url.slice(index + 1));

        if (params && params[page_param_key]) {
          page = parseInt(params[page_param_key], 10);
        }
      }
      query = page_param_key + "=" + page;

      window.wcpt_attempt_ajax($container, query, append, "paginate");
    },
  );
})(jQuery);

// module: persistent add-to-cart checkbox state across pages
(function ($) {
  // ---------------------------------------------------------------------------
  // state
  // ---------------------------------------------------------------------------

  var memoryState = {};
  var pendingRestoreState = {};
  var suppressVariationPersistMutations = false;
  var isRestoring = false;

  function getState() {
    return memoryState;
  }

  function publishState() {
    window.wcpt_cart_checked_state = memoryState;
  }

  // ---------------------------------------------------------------------------
  // helpers
  // ---------------------------------------------------------------------------

  var QTY_SELECTOR = "input.qty, select.wcpt-qty-select";

  function getPersistedQtyInput($rowElements) {
    var $wcptQty = $rowElements
      .find(".wcpt-quantity input.qty, .wcpt-quantity select.wcpt-qty-select")
      .first();

    if ($wcptQty.length) {
      return $wcptQty;
    }

    var $formQty = $rowElements.find(".variations_form input.qty").first();
    if ($formQty.length) {
      return $formQty;
    }

    return $rowElements.find(QTY_SELECTOR).first();
  }

  function rowKey($row) {
    return typeof window.wcpt_get_row_key === "function"
      ? window.wcpt_get_row_key($row) || ""
      : "";
  }

  function getRowElements($row) {
    if (typeof window.wcpt_get_sibling_rows === "function") {
      var $siblings = window.wcpt_get_sibling_rows($row);
      if ($siblings && $siblings.length) {
        return $siblings;
      }
    }
    return $row;
  }

  function getPrimaryRow($row) {
    if (typeof window.wcpt_get_original_row === "function") {
      var $original = window.wcpt_get_original_row($row);
      if ($original && $original.length) {
        return $original;
      }
    }
    if ($row.closest("table").hasClass("frzTbl-clone-table")) {
      return $();
    }
    return $row;
  }

  function resolvePrimaryRow($row) {
    var $primary = getPrimaryRow($row);
    return $primary.length ? $primary : $row;
  }

  function isVariableRow($row) {
    return (
      $row.hasClass("wcpt-product-type-variable") ||
      $row.attr("data-wcpt-type") == "variable"
    );
  }

  function getTableContext($row) {
    var $primaryRow = resolvePrimaryRow($row),
      $container = $primaryRow.closest(".wcpt");

    if (!$container.length || typeof wcpt_util === "undefined") {
      return null;
    }

    var table_id = wcpt_util.get_table_id($container);
    if (!table_id) {
      return null;
    }

    return { $row: $primaryRow, $container: $container, table_id: table_id };
  }

  function variationIdsMatch(a, b) {
    return a && b && String(a) === String(b);
  }

  function releaseRestoreSuppress() {
    queueMicrotask(function () {
      suppressVariationPersistMutations = false;
    });
  }

  function getVariationRowTarget($row) {
    var $target = isVariableRow($row)
      ? $row
      : $row.find(".wcpt-product-type-variable").first();

    return $target.length ? $target : $row;
  }

  function findVariationInForm($form, variationId) {
    var variations = parseJsonAttr($form, "data-product_variations"),
      found = null;

    $.each(variations || [], function (index, value) {
      if (variationIdsMatch(value.variation_id, variationId)) {
        found = value;
        return false;
      }
    });

    return found;
  }

  function readFormAttributes($form) {
    var attributes = {};

    $form.find(".variations select").each(function () {
      var $select = $(this),
        name = $select.attr("name");

      if (name) {
        attributes[name] = $select.val();
      }
    });

    return attributes;
  }

  function isVariationPurchasable(variation) {
    return !!(
      variation &&
      variation.is_purchasable &&
      variation.is_in_stock &&
      variation.variation_is_visible
    );
  }

  function eachVariationAttributeSelect($rows, fn) {
    $rows.find(".wcpt-select-variation-attribute-term").each(function () {
      var $select = $(this),
        name = $select.attr("data-wcpt-attribute");

      if (name) {
        fn($select, name);
      }
    });

    $rows.find(".variations_form .variations select").each(function () {
      var $select = $(this),
        name = $select.attr("name");

      if (name) {
        fn($select, name);
      }
    });
  }

  function buildSelectVariationMeta(meta, $form, variationId) {
    var variation = findVariationInForm($form, variationId);

    if (variation) {
      meta.variation = variation;
    }

    meta.attributes = readFormAttributes($form);
    meta.variation_id = String(variationId);
    meta.variation_found = true;
    meta.variation_selected = true;
    meta.variation_available = isVariationPurchasable(meta.variation);

    return meta;
  }

  function triggerSelectVariation($target, meta) {
    $target.trigger("select_variation", meta);
  }

  function whenCartFormVariationReady(
    $primaryRow,
    $form,
    variationId,
    onReady,
  ) {
    var finished = false;

    function finish() {
      if (finished) {
        return;
      }
      finished = true;
      $primaryRow.off(".wcptPersistRestore");
      $form.off(".wcptPersistRestore");
      onReady();
    }

    function isResolved() {
      return variationIdsMatch(
        $form.find("input.variation_id").val(),
        variationId,
      );
    }

    $primaryRow.on("select_variation.wcptPersistRestore", function (e, data) {
      if (variationIdsMatch(data && data.variation_id, variationId)) {
        finish();
      }
    });

    $form.on(
      "woocommerce_variation_has_changed.wcptPersistRestore",
      function () {
        if (isResolved()) {
          finish();
        }
      },
    );

    $form.trigger("check_variations");

    if (isResolved()) {
      finish();
    }
  }

  function parseJsonAttr($el, attr) {
    var raw = $el.attr(attr);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function getRowVariationAttributes($row) {
    if ($row.hasClass("wcpt-product-type-variation")) {
      return parseJsonAttr($row, "data-wcpt-variation-attributes");
    }

    var attributes = $row.data("wcpt_attributes");
    attributes =
      attributes && !$.isEmptyObject(attributes)
        ? $.extend({}, attributes)
        : {};

    eachVariationAttributeSelect($row, function ($select, name) {
      var val = $select.val();
      if (val) {
        attributes[name] = val;
      }
    });

    return $.isEmptyObject(attributes) ? null : attributes;
  }

  function findPersistedEntry(
    tableState,
    productId,
    variationId,
    variableProduct,
  ) {
    if (!tableState || !productId) {
      return null;
    }

    if (variationId) {
      var variationKey = "v:" + String(variationId);
      if (tableState[variationKey]) {
        return { key: variationKey, entry: tableState[variationKey] };
      }
    }

    var foundKey = null;
    var foundEntry = null;

    $.each(tableState, function (stateKey, entry) {
      if (
        foundEntry ||
        !entry ||
        String(entry.product_id) !== String(productId)
      ) {
        return;
      }

      if (variationId) {
        if (variationIdsMatch(entry.variation_id, variationId)) {
          foundKey = stateKey;
          foundEntry = entry;
        }
      } else if (variableProduct) {
        if (entry.variation_id) {
          foundKey = stateKey;
          foundEntry = entry;
        }
      } else if (!entry.variation_id) {
        foundKey = stateKey;
        foundEntry = entry;
      }
    });

    return foundEntry ? { key: foundKey, entry: foundEntry } : null;
  }

  function resolveRestoreKey(match, productId) {
    if (match.key) {
      return match.key;
    }
    if (match.entry.variation_id) {
      return "v:" + String(match.entry.variation_id);
    }
    if (productId) {
      return "p:" + String(productId);
    }
    return "";
  }

  function findRestoreMatch(tableState, $row) {
    var productId = $row.attr("data-wcpt-product-id"),
      variationId =
        $row.attr("data-wcpt-variation-id") || $row.data("wcpt_variation_id");

    if (isVariableRow($row) && productId) {
      return findPersistedEntry(tableState, productId, false, true);
    }

    var match = findPersistedEntry(tableState, productId, variationId);
    if (!match) {
      var key = rowKey($row);
      if (key && tableState[key]) {
        match = { key: key, entry: tableState[key] };
      }
    }
    return match;
  }

  // ---------------------------------------------------------------------------
  // entry build / apply
  // ---------------------------------------------------------------------------

  function buildPersistedEntry($row) {
    var $rowElements = getRowElements($row),
      $qty = getPersistedQtyInput($rowElements),
      qtyVal = $qty.length ? parseFloat($qty.val()) : 1,
      unitPrice = parseFloat($row.attr("data-wcpt-price"));

    if (isNaN(qtyVal) || qtyVal <= 0) {
      qtyVal = 1;
    }

    if (isVariableRow($row)) {
      var variationData = $row.data("wcpt_variation");
      if (variationData && !isNaN(parseFloat(variationData.display_price))) {
        unitPrice = parseFloat(variationData.display_price);
      }
    }

    if (isNaN(unitPrice)) {
      unitPrice = 0;
    }

    return {
      product_id: $row.attr("data-wcpt-product-id"),
      variation_id: String(
        $row.attr("data-wcpt-variation-id") ||
          $row.data("wcpt_variation_id") ||
          "",
      ),
      attributes: getRowVariationAttributes($row),
      qty: qtyVal,
      total: (unitPrice * qtyVal * 1e12) / 1e12,
    };
  }

  function applyPersistedQty($rowElements, qtyVal) {
    if (isNaN(qtyVal) || qtyVal <= 0) {
      return;
    }

    var $targets = $rowElements
      .find(".wcpt-quantity input.qty, .wcpt-quantity select.wcpt-qty-select")
      .add($rowElements.find(".variations_form input.qty"));

    if (!$targets.length) {
      $targets = $rowElements.find(QTY_SELECTOR);
    }

    $targets.each(function () {
      var $qtyInput = $(this);
      $qtyInput.val(qtyVal);
      if (!$qtyInput.closest("form.cart").length) {
        $qtyInput.trigger("change");
      }
    });
  }

  function applyPersistedQtyWhenReady($rowElements, qtyVal, onDone) {
    var finished = false;

    function complete() {
      if (finished) {
        return;
      }
      finished = true;
      if (onDone) {
        onDone();
      }
    }

    function setQty() {
      applyPersistedQty($rowElements, qtyVal);
    }

    if (isNaN(qtyVal) || qtyVal <= 0) {
      complete();
      return;
    }

    var $form = $rowElements.find(".variations_form").first();
    if (!$form.length) {
      setQty();
      complete();
      return;
    }

    // WC cart form re-renders qty on show_variation — apply after that settles
    $form.one(
      "show_variation.wcptPersistQty found_variation.wcptPersistQty",
      function () {
        setQty();
        complete();
      },
    );

    queueMicrotask(setQty);

    requestAnimationFrame(function () {
      setQty();
      complete();
    });
  }

  function applyPersistedCheckboxAndQty($row, entry) {
    if (!$row || !entry) {
      return;
    }

    var $primaryRow = resolvePrimaryRow($row),
      $rowElements = getRowElements($primaryRow),
      qtyVal = parseFloat(entry.qty);

    function checkAndApply() {
      var $enabledCb = $rowElements
        .find(".wcpt-cart-checkbox")
        .not(":disabled")
        .first();

      if (!$enabledCb.length) {
        return false;
      }

      isRestoring = true;
      $primaryRow.trigger("_wcpt_checkbox_change", true);

      if (!isNaN(qtyVal) && qtyVal > 0) {
        applyPersistedQtyWhenReady($rowElements, qtyVal, function () {
          isRestoring = false;
        });
      } else {
        isRestoring = false;
      }

      return true;
    }

    if (checkAndApply()) {
      return;
    }

    $primaryRow.one("select_variation.wcptPersistCheckbox", function (e, data) {
      if (data && data.variation_selected && data.variation_id) {
        checkAndApply();
      }
    });
  }

  // ---------------------------------------------------------------------------
  // state mutations
  // ---------------------------------------------------------------------------

  function syncContainerMirror($container, table_id) {
    $container.data(
      "wcpt_all_checked",
      memoryState[table_id] ? memoryState[table_id] : {},
    );
  }

  function refreshFloatingTrigger() {
    if (typeof window.wcpt_checkbox_trigger_init === "function") {
      window.wcpt_checkbox_trigger_init();
    }
  }

  function commitTableState(table_id, $container) {
    if (
      memoryState[table_id] &&
      Object.keys(memoryState[table_id]).length === 0
    ) {
      delete memoryState[table_id];
    }
    if ($container && $container.length) {
      syncContainerMirror($container, table_id);
    }
    publishState();
    refreshFloatingTrigger();
  }

  function flushVisibleRows($container) {
    if (!$container || !$container.length || typeof wcpt_util === "undefined") {
      return;
    }

    var flushedVariableProducts = {};

    $container.find(".wcpt-row").each(function () {
      var $primaryRow = getPrimaryRow($(this));

      if (!$primaryRow.length || !$primaryRow.data("wcpt_checked")) {
        return;
      }

      if (
        isVariableRow($primaryRow) &&
        !$primaryRow.data("wcpt_variation_id")
      ) {
        return;
      }

      var productId = $primaryRow.attr("data-wcpt-product-id");
      if (productId && isVariableRow($primaryRow)) {
        if (flushedVariableProducts[productId]) {
          return;
        }
        flushedVariableProducts[productId] = true;
      }

      saveRow($primaryRow);
    });
  }

  function pruneUncheckedVisibleEntries($container) {
    if (!$container || !$container.length || typeof wcpt_util === "undefined") {
      return;
    }

    var table_id = wcpt_util.get_table_id($container);
    if (!table_id || !memoryState[table_id]) {
      return;
    }

    var visibleProductIds = {},
      checkedProductIds = {};

    $container.find(".wcpt-row").each(function () {
      var $primaryRow = getPrimaryRow($(this));
      if (!$primaryRow.length) {
        return;
      }

      var productId = $primaryRow.attr("data-wcpt-product-id");
      if (!productId) {
        return;
      }

      visibleProductIds[String(productId)] = true;

      if ($primaryRow.data("wcpt_checked")) {
        checkedProductIds[String(productId)] = true;
      }
    });

    var tableState = memoryState[table_id],
      removed = false;

    $.each(tableState, function (key, entry) {
      if (!entry || !entry.product_id) {
        return;
      }

      var productId = String(entry.product_id);
      if (!visibleProductIds[productId] || checkedProductIds[productId]) {
        return;
      }

      delete tableState[key];
      removed = true;
    });

    if (removed) {
      commitTableState(table_id, $container);
    }
  }

  function finalizeTablePage($container) {
    queueMicrotask(function () {
      if ($container && $container.length) {
        // pruneUncheckedVisibleEntries($container);

        if (typeof wcpt_util !== "undefined") {
          var table_id = wcpt_util.get_table_id($container);
          if (table_id) {
            syncContainerMirror($container, table_id);
          }
        }
      }

      releaseRestoreSuppress();
      refreshFloatingTrigger();
    });
  }

  function saveRow($row) {
    var ctx = getTableContext($row);
    if (!ctx) {
      return;
    }

    $row = ctx.$row;

    if (!$row.data("wcpt_checked")) {
      return;
    }

    var key = rowKey($row);
    if (!key) {
      return;
    }

    if (isVariableRow($row) && !$row.data("wcpt_variation_id")) {
      return;
    }

    if (!memoryState[ctx.table_id]) {
      memoryState[ctx.table_id] = {};
    }

    if (isVariableRow($row)) {
      removePersistedEntriesForProduct(
        ctx.table_id,
        $row.attr("data-wcpt-product-id"),
        $row.data("wcpt_variation_id"),
        ctx.$container,
        true,
      );
    }

    memoryState[ctx.table_id][key] = buildPersistedEntry($row);
    commitTableState(ctx.table_id, ctx.$container);
  }

  function removePersistedEntriesForProduct(
    table_id,
    productId,
    exceptVariationId,
    $container,
    skipPublish,
  ) {
    if (!table_id || !productId || !memoryState[table_id]) {
      return false;
    }

    var tableState = memoryState[table_id],
      removed = false;

    $.each(tableState, function (stateKey, entry) {
      if (!entry || String(entry.product_id) !== String(productId)) {
        return;
      }

      if (
        exceptVariationId &&
        entry.variation_id &&
        String(entry.variation_id) === String(exceptVariationId)
      ) {
        return;
      }

      delete tableState[stateKey];
      removed = true;
    });

    if (!removed) {
      return false;
    }

    if (!skipPublish) {
      commitTableState(table_id, $container);
    }
    return true;
  }

  function removeRow($row) {
    if (isRestoring) {
      return;
    }

    var ctx = getTableContext($row);
    if (!ctx || !memoryState[ctx.table_id]) {
      return;
    }

    var key = rowKey(ctx.$row);
    if (!key || !memoryState[ctx.table_id][key]) {
      return;
    }

    delete memoryState[ctx.table_id][key];
    commitTableState(ctx.table_id, ctx.$container);
  }

  function hasPersistedVariableProduct(table_id, productId) {
    if (!table_id || !productId) {
      return false;
    }

    var state = pendingRestoreState[table_id] || memoryState[table_id] || null;

    return !!findPersistedEntry(state, productId, false, true);
  }

  function clearTable(table_id, $container) {
    if (memoryState[table_id]) {
      delete memoryState[table_id];
      publishState();
    }

    if ($container && $container.length) {
      $container.data("wcpt_all_checked", {});
    }
    refreshFloatingTrigger();
  }

  // ---------------------------------------------------------------------------
  // restore
  // ---------------------------------------------------------------------------

  function getVariationMetaFromEntry($row, entry) {
    var $rows = getRowElements($row),
      variationId = String(entry.variation_id),
      meta = {
        variation_id: variationId,
        complete_match: true,
        attributes: entry.attributes ? $.extend({}, entry.attributes) : {},
        variation: false,
        variation_found: true,
        variation_selected: true,
        variation_available: true,
      },
      $option = $rows
        .find(
          '.wcpt-select-variation-dropdown option[value="' + variationId + '"]',
        )
        .first(),
      $radioWrap = $option.length
        ? $()
        : $rows
            .find('.wcpt-variation-radio[value="' + variationId + '"]')
            .first()
            .closest(".wcpt-select-variation"),
      $source = $option.length ? $option : $radioWrap,
      $form = $rows.find(".variations_form").first();

    if ($source.length) {
      var attrs = parseJsonAttr($source, "data-wcpt-attributes"),
        variation = parseJsonAttr($source, "data-wcpt-variation");

      if (attrs) {
        meta.attributes = attrs;
      }
      if (variation) {
        meta.variation = variation;
      }
      meta.complete_match = $source.hasClass("wcpt-complete_match");
    }

    if ($form.length && ($.isEmptyObject(meta.attributes) || !meta.variation)) {
      var variation = findVariationInForm($form, variationId);

      if (variation) {
        if ($.isEmptyObject(meta.attributes) && variation.attributes) {
          meta.attributes = $.extend({}, variation.attributes);
        }
        if (!meta.variation) {
          meta.variation = variation;
        }
      }
    }

    return meta;
  }

  function applyAttributeSelects($row, attributes) {
    if (!attributes) {
      return;
    }

    eachVariationAttributeSelect(
      getRowElements($row),
      function ($select, name) {
        if (typeof attributes[name] !== "undefined") {
          $select.val(attributes[name]);
        }
      },
    );
  }

  function rowNeedsPrepWait($row) {
    if (!isVariableRow($row)) {
      return false;
    }

    return !!getRowElements($row).find(
      ".variations_form, .wcpt-select-variation-dropdown, .wcpt-variation-radio",
    ).length;
  }

  function whenRowPrepComplete($row, callback) {
    var $primaryRow = resolvePrimaryRow($row);

    if ($primaryRow.data("wcpt_prep_variation_complete")) {
      callback();
      return;
    }

    $primaryRow.one("wcpt_row_prep_variation_complete", callback);
  }

  function selectPersistedVariation($row, entry, callback) {
    if (!entry || !entry.variation_id) {
      if (callback) {
        callback();
      }
      return;
    }

    var $primaryRow = resolvePrimaryRow($row),
      $rows = getRowElements($primaryRow),
      variationId = String(entry.variation_id),
      meta = getVariationMetaFromEntry($primaryRow, entry),
      $form = $rows.find(".variations_form").first(),
      $dropdown = $rows.find(".wcpt-select-variation-dropdown"),
      $radio = $rows.find('.wcpt-variation-radio[value="' + variationId + '"]'),
      $attrSelects = $rows.find(".wcpt-select-variation-attribute-term"),
      $target = getVariationRowTarget($primaryRow);

    isRestoring = true;
    applyAttributeSelects($primaryRow, meta.attributes);

    function finishVariationRestore() {
      isRestoring = false;
      if (callback) {
        callback();
      }
    }

    function triggerControl($control, setup) {
      setup();
      $control.trigger("change");
      finishVariationRestore();
    }

    if ($dropdown.length) {
      triggerControl($dropdown, function () {
        $dropdown.val(variationId);
      });
      return;
    }

    if ($radio.length) {
      triggerControl($radio, function () {
        $radio.prop("checked", true);
      });
      return;
    }

    if ($form.length) {
      whenCartFormVariationReady($primaryRow, $form, variationId, function () {
        triggerSelectVariation(
          $target,
          buildSelectVariationMeta(meta, $form, variationId),
        );
        finishVariationRestore();
      });
      return;
    }

    if ($attrSelects.length) {
      $target.one(
        "select_variation.wcptPersistRestore",
        finishVariationRestore,
      );
      $attrSelects.trigger("change");
      return;
    }

    triggerSelectVariation($target, meta);
    finishVariationRestore();
  }

  function restorePersistedRow($row, entry, onComplete) {
    function runRestore() {
      if (isVariableRow($row) && entry.variation_id) {
        selectPersistedVariation($row, entry, onComplete);
        return;
      }

      applyPersistedCheckboxAndQty($row, entry);
      if (onComplete) {
        onComplete();
      }
    }

    if (rowNeedsPrepWait($row)) {
      whenRowPrepComplete($row, runRestore);
      return;
    }

    runRestore();
  }

  function restoreTablePage($container) {
    if (typeof wcpt_util === "undefined") {
      releaseRestoreSuppress();
      return;
    }

    var table_id = wcpt_util.get_table_id($container);
    if (!table_id) {
      releaseRestoreSuppress();
      return;
    }

    var tableState =
      pendingRestoreState[table_id] ||
      (memoryState[table_id]
        ? $.extend(true, {}, memoryState[table_id])
        : null);

    delete pendingRestoreState[table_id];

    if (!tableState || $.isEmptyObject(tableState)) {
      finalizeTablePage($container);
      return;
    }

    if (!memoryState[table_id]) {
      memoryState[table_id] = $.extend(true, {}, tableState);
    }

    publishState();

    var restoredKeys = {},
      restoredVariableProducts = {},
      pendingRestores = 0;

    function finishRestoreCycle() {
      pendingRestores--;
      if (pendingRestores <= 0) {
        finalizeTablePage($container);
      }
    }

    $container.find(".wcpt-row").each(function () {
      var $primaryRow = getPrimaryRow($(this));
      if (!$primaryRow.length) {
        return;
      }

      var productId = $primaryRow.attr("data-wcpt-product-id"),
        match,
        restoreKey;

      if (isVariableRow($primaryRow) && productId) {
        if (restoredVariableProducts[productId]) {
          return;
        }
        match = findPersistedEntry(tableState, productId, false, true);
        if (!match) {
          return;
        }
        restoredVariableProducts[productId] = true;
        restoreKey = "p:" + String(productId);
      } else {
        match = findRestoreMatch(tableState, $primaryRow);
        if (!match) {
          return;
        }
        restoreKey = resolveRestoreKey(match, productId);
      }

      if (!restoreKey || restoredKeys[restoreKey]) {
        return;
      }

      restoredKeys[restoreKey] = true;
      pendingRestores++;
      restorePersistedRow($primaryRow, match.entry, finishRestoreCycle);
    });

    if (pendingRestores <= 0) {
      finalizeTablePage($container);
    }
  }

  function onVariationSelected($row, data) {
    var ctx = getTableContext($row);
    if (!ctx) {
      return;
    }

    var productId = ctx.$row.attr("data-wcpt-product-id");
    if (!productId) {
      return;
    }

    var variationId =
        data && data.variation_id ? String(data.variation_id) : "",
      isSelected = !!(data && data.variation_selected && variationId);

    if (isSelected) {
      var match = memoryState[ctx.table_id]
        ? findPersistedEntry(memoryState[ctx.table_id], productId, variationId)
        : null;

      if (match) {
        applyPersistedCheckboxAndQty(ctx.$row, match.entry);
        return;
      }
    }

    if (isRestoring || suppressVariationPersistMutations) {
      return;
    }

    if (!isSelected) {
      removePersistedEntriesForProduct(
        ctx.table_id,
        productId,
        false,
        ctx.$container,
      );
      return;
    }

    removePersistedEntriesForProduct(
      ctx.table_id,
      productId,
      variationId,
      ctx.$container,
    );

    if (ctx.$row.data("wcpt_checked")) {
      saveRow(ctx.$row);
    }
  }

  // ---------------------------------------------------------------------------
  // cart payload integration
  // ---------------------------------------------------------------------------

  function aggregateOffPageIntoPayload(tableContainersById, payload) {
    if (typeof wcpt_util === "undefined" || !tableContainersById || !payload) {
      return;
    }

    var products = payload.products || {},
      variations = payload.variations || {},
      attributes = payload.attributes || {};

    try {
      $.each(tableContainersById, function (table_id, $container) {
        if (!memoryState[table_id]) {
          return;
        }

        $.each(memoryState[table_id], function (key, entry) {
          if (!entry || !entry.product_id) {
            return;
          }

          var product_id = String(entry.product_id),
            variation_id = entry.variation_id
              ? String(entry.variation_id)
              : false,
            qty = parseFloat(entry.qty);

          if (isNaN(qty) || qty <= 0) {
            qty = 1;
          }

          var $candidate_rows = $container.find(
            '.wcpt-row[data-wcpt-product-id="' + product_id + '"]',
          );

          if (variation_id) {
            $candidate_rows = $candidate_rows.filter(function () {
              var $r = $(this);
              return (
                $r.attr("data-wcpt-variation-id") === variation_id ||
                String($r.data("wcpt_variation_id")) === variation_id
              );
            });
          }

          var has_local_checked = $candidate_rows.filter(function () {
            return !!$(this).data("wcpt_checked");
          }).length;

          if (has_local_checked) {
            return;
          }

          if (typeof products[product_id] === "undefined") {
            products[product_id] = qty;
          } else {
            products[product_id] += qty;
          }

          if (variation_id) {
            if (!variations[product_id]) {
              variations[product_id] = {};
            }
            if (!variations[product_id][variation_id]) {
              variations[product_id][variation_id] = qty;
            } else {
              variations[product_id][variation_id] += qty;
            }

            if (entry.attributes) {
              attributes[variation_id] = entry.attributes;
            }
          }
        });
      });
    } catch (e) {
      // ignore aggregation failures
    }

    payload.products = products;
    payload.variations = variations;
    payload.attributes = attributes;
  }

  function clearTables(tableContainersById) {
    if (typeof wcpt_util === "undefined" || !tableContainersById) {
      return;
    }

    $.each(tableContainersById, function (table_id, $container) {
      if (!table_id || !$container || !$container.length) {
        return;
      }
      clearTable(table_id, $container);
    });
  }

  // ---------------------------------------------------------------------------
  // event bindings
  // ---------------------------------------------------------------------------

  // save on check
  $("body").on("wcpt_checkbox_change", ".wcpt-row", function (e, state) {
    if (isRestoring || suppressVariationPersistMutations || !state) {
      return;
    }
    saveRow($(this));
  });

  $("body").on("change", ".wcpt-cart-checkbox", function () {
    if (isRestoring || suppressVariationPersistMutations) {
      return;
    }
    var $cb = $(this);
    if (!$cb.prop("checked")) {
      removeRow($cb.closest(".wcpt-row"));
    }
  });

  // qty -> 0 removes persisted row (not wcpt_checkbox_change false — prep resets fire that too)
  $("body").on(
    "change",
    ".wcpt input.qty, .wcpt select.wcpt-qty-select",
    function () {
      if (isRestoring || suppressVariationPersistMutations) {
        return;
      }

      var $this = $(this);
      if ($this.closest("form.cart").length) {
        return;
      }

      var val = parseFloat($this.val());
      if (isNaN(val) || val <= 0) {
        var $row = $this.closest(".wcpt-row");
        if (typeof window.wcpt_get_original_row === "function") {
          $row = window.wcpt_get_original_row($row);
        }
        removeRow($row);
        return;
      }

      var $row = $this.closest(".wcpt-row");
      if (typeof window.wcpt_get_original_row === "function") {
        $row = window.wcpt_get_original_row($row);
      }

      if (isVariableRow($row) && !$row.data("wcpt_variation_id")) {
        return;
      }

      if ($row.data("wcpt_checked")) {
        saveRow($row);
      }
    },
  );

  // flush checked rows before DOM is replaced (fast pagination)
  $("body").on("wcpt_before_ajax_container_replace", function (e, data) {
    if (!data || !data.$container) {
      return;
    }
    flushVisibleRows(data.$container);
  });

  // snapshot before prep_variation_options can clear persisted rows via qty reset
  $("body").on("wcpt_before_every_load", ".wcpt", function () {
    if (typeof wcpt_util === "undefined") {
      return;
    }

    var table_id = wcpt_util.get_table_id($(this));
    if (table_id && memoryState[table_id]) {
      pendingRestoreState[table_id] = $.extend(true, {}, memoryState[table_id]);
    }

    suppressVariationPersistMutations = true;
  });

  $("body").on(
    "select_variation",
    ".wcpt-row.wcpt-product-type-variable",
    function (e, data) {
      var $row = $(this);
      queueMicrotask(function () {
        onVariationSelected($row, data);
      });
    },
  );

  // run after freeze-table layout so sibling rows exist for restore
  $("body").on("wcpt_layout", ".wcpt", function (e, data) {
    if (!data || data.source !== "after_every_load") {
      return;
    }

    restoreTablePage($(this));
  });

  $(document).on(
    "wcpt_clear_all_checked_for_table",
    function (e, table_id, $container) {
      clearTable(table_id, $container);
    },
  );

  // ---------------------------------------------------------------------------
  // public API
  // ---------------------------------------------------------------------------

  window.wcpt_cart_checkbox_persist = {
    getState: getState,
    hasPersistedVariableProduct: hasPersistedVariableProduct,
    aggregateOffPageIntoPayload: aggregateOffPageIntoPayload,
    clearTables: clearTables,
  };

  publishState();
})(jQuery);

// module: product compare
(function ($) {
  // ---- Compare State "API" ----

  // Separate cookie for WCPT native compare logic
  var WCPT_COMPARE_COOKIE = "wcpt_compare_products";

  // Get products in compare (array of strings)
  function getCompareIDs() {
    var val = getCookie(WCPT_COMPARE_COOKIE);
    if (!val || val === "null") return [];
    return val
      .split(",")
      .map(function (v) {
        return v.trim();
      })
      .filter(function (v) {
        return !!v;
      });
  }

  // Set products in compare (array of strings)
  function setCompareIDs(ids) {
    setCookie(WCPT_COMPARE_COOKIE, ids.join(","), 30); // 30 day expiry for native compare
    $(document).trigger("wcpt_compare_changed", [ids]); // Broadcast state change
  }

  // Add/remove by id (API helpers)
  function addToCompare(id) {
    var ids = getCompareIDs();
    id = String(id);
    if (ids.indexOf(id) === -1) {
      ids.push(id);
      setCompareIDs(ids);
    }
  }
  function removeFromCompare(id) {
    var ids = getCompareIDs();
    id = String(id);
    var idx = ids.indexOf(id);
    if (idx !== -1) {
      ids.splice(idx, 1);
      setCompareIDs(ids);
    }
  }
  function isInCompare(id) {
    var ids = getCompareIDs();
    return ids.indexOf(String(id)) !== -1;
  }
  function clearCompare() {
    setCompareIDs([]);
  }

  // Expose public API
  window.wcptCompare = {
    getIDs: getCompareIDs,
    setIDs: setCompareIDs,
    add: addToCompare,
    remove: removeFromCompare,
    isIn: isInCompare,
    clear: clearCompare,
  };

  // --- Cookie utils
  function getCookie(name) {
    var nameEQ = name + "=";
    var ca = document.cookie.split(";");
    for (var i = 0; i < ca.length; i++) {
      var c = ca[i].trim();
      if (c.indexOf(nameEQ) === 0)
        return decodeURIComponent(c.substring(nameEQ.length));
    }
    return "";
  }

  function setCookie(name, val, days) {
    var d = new Date();
    d.setTime(d.getTime() + days * 24 * 60 * 60 * 1000);
    var expires = "expires=" + d.toUTCString();
    document.cookie =
      name + "=" + encodeURIComponent(val) + "; " + expires + "; path=/";
  }

  // --- UI STATE REFRESH ---

  // Helper function to get product/variation ID from row
  function getProductIdFromRow($row) {
    // First check for variation_id (using .data() for variable products with selected variation)
    var variationId = $row.data("wcpt_variation_id");
    if (variationId) {
      return String(variationId);
    }
    // Then check for data-wcpt-variation-id attribute (for variation products)
    var variationIdAttr = $row.attr("data-wcpt-variation-id");
    if (variationIdAttr) {
      return String(variationIdAttr);
    }
    // Finally fall back to product ID
    var productId = $row.attr("data-wcpt-product-id");
    if (productId) {
      return String(productId);
    }
    return "";
  }

  function updateCompareButtonStates(forceIDs) {
    // Optionally accept an override ids (for API parity/event-coalescing)
    var ids = forceIDs || getCompareIDs();

    $(".wcpt-compare-button").each(function () {
      var $btn = $(this);
      var $row = $btn.closest(".wcpt-row");
      var id = getProductIdFromRow($row);
      var $count = $btn.find(".wcpt-compare-button__count");
      var $input = $btn.find("input[type='checkbox']");
      if (!id) return;

      // Update button's data attribute to match current row state
      $btn.attr("data-wcpt-product-id", id);

      var inCompare = ids.indexOf(id) !== -1;
      if (inCompare) {
        $btn.removeClass("wcpt-not-in-compare").addClass("wcpt-in-compare");
        $input.prop("checked", true);
      } else {
        $btn.removeClass("wcpt-in-compare").addClass("wcpt-not-in-compare");
        $input.prop("checked", false);
      }
      if ($count.length) {
        $count.text("(" + ids.length + ")");
      }
    });
  }

  // ---- WCOSC SYNC API (completely separate from native)
  // When possible, keep woosc integration as *optionally* in sync for visuals
  function updateWooscButtonStatesSyncWithWCPT() {
    if (typeof woosc_vars == "undefined") return;
    // Set the WOOSC cookie value to our (WCPT) compare IDs
    var woosc_cookie_name = "woosc_products_" + woosc_vars.user_id;
    var wcpt_ids = getCompareIDs();
    setCookie(woosc_cookie_name, wcpt_ids.join(","), 30);

    // Use wcpt_ids for button state sync
    $(".woosc-btn").each(function () {
      var $btn = $(this);
      var id = $btn.attr("data-id");
      if (wcpt_ids.indexOf(String(id)) !== -1) {
        $btn.addClass("woosc-btn-added woosc-added");
      } else {
        $btn.removeClass("woosc-btn-added woosc-added");
      }
    });
  }

  // ---- UI/State Observers ----

  // Initial render/init: get compare state from cookie and update UI
  function initCompareUI() {
    updateCompareButtonStates();
    updateWooscButtonStatesSyncWithWCPT();
  }

  $(function () {
    initCompareUI();
  });

  // Also update on ajax table reloads
  $(document).on("wcpt_after_every_load", function () {
    updateCompareButtonStates();
    updateWooscButtonStatesSyncWithWCPT();
  });

  // Any time our compare state changes (API), refresh UI
  $(document).on("wcpt_compare_changed", function (e, ids) {
    if (!ids) ids = getCompareIDs();
    updateCompareButtonStates(ids);
    updateWooscButtonStatesSyncWithWCPT();
    // ^ Only for visual update, but NOT to modify woosc cookie.
  });

  // ---- Button Event Listeners ----

  // Main click handler: toggle state, update UI/state, NO interference with woosc
  $(document).on("click", ".wcpt-compare-button", function (e) {
    // If the event is from a checkbox (or woosc-integration), skip here
    if (
      $(e.target).hasClass("wcpt-compare-button__external-link") ||
      $(e.target).closest(".wcpt-compare-button__external-link").length ||
      $(e.target).hasClass("woosc-btn") ||
      $(e.target).closest(".woosc-btn").length ||
      $(e.target).hasClass("wcpt-compare-button__icon")
    ) {
      return;
    }

    var $btn = $(this);
    var $row = $btn.closest(".wcpt-row");
    var id = getProductIdFromRow($row);
    if (!id) return;

    // Update button's data attribute to match current row state
    $btn.attr("data-wcpt-product-id", id);

    if (isInCompare(id)) {
      removeFromCompare(id);
    } else {
      addToCompare(id);
      setTimeout(function () {
        $(".woosc-btn.woosc-added").first().trigger("click");
      }, 100);
    }
    // UI updates after wcpt_compare_changed event
  });

  // push changes from woosc to wcpt
  $(document).on("woosc_change_count", function (e, count) {
    var woosc_cookie_name = "woosc_products_" + woosc_vars.user_id;
    var woosc_compare_ids = getCookie(woosc_cookie_name) || [];

    setCompareIDs(
      typeof woosc_compare_ids === "string"
        ? woosc_compare_ids.split(",")
        : woosc_compare_ids,
    );
    updateCompareButtonStates();
  });

  // Listen for select_variation event to update button ID and initialize state
  $(document).on("select_variation", ".wcpt-row", function (e, data) {
    var $row = $(this);
    var $btn = $row.find(".wcpt-compare-button");

    if (!$btn.length) return;

    // Get the current ID from row (will prioritize variation_id if available)
    var id = getProductIdFromRow($row);

    if (id) {
      // Update button's data attribute
      $btn.attr("data-wcpt-product-id", id);

      // Initialize button state with current compare state
      var ids = getCompareIDs();
      var inCompare = ids.indexOf(id) !== -1;
      var $count = $btn.find(".wcpt-compare-button__count");
      var $input = $btn.find("input[type='checkbox']");

      if (inCompare) {
        $btn.removeClass("wcpt-not-in-compare").addClass("wcpt-in-compare");
        $input.prop("checked", true);
      } else {
        $btn.removeClass("wcpt-in-compare").addClass("wcpt-not-in-compare");
        $input.prop("checked", false);
      }

      if ($count.length) {
        $count.text("(" + ids.length + ")");
      }
    }
  });
})(jQuery);

// module: product quick view
(function ($) {
  $(document).on("click", ".wcpt-quick-view-button", function (e) {
    if ($(e.target).closest(".woosq-btn").length) {
      return;
    }

    var $btn = $(this);
    $btn.find(".woosq-btn").click();
  });
})(jQuery);
