$(function() {

    $('a[href^="#"]').click(function(event) {
        var hash = $(this).attr('href');
        var target = hash && document.getElementById(hash.slice(1));
        if (!target) return;
        event.preventDefault();
        $('html, body').animate({
            scrollTop: $(target).offset().top - 96 //можно вычесть высоту меню
        }, 500);
        return false;
    });

    $('.menu__btn').on('click', function() {
        // e.preventDefault;
        $(this).toggleClass('menu__btn-active');
        $('.menu ul').slideToggle();

    });



    $('.promotion__slider').slick({
        nextArrow: '<button type="button" class="slick-btn slick-next"></button>',
        prevArrow: '<button type="button" class="slick-btn slick-prev">P</button>',
        // infinite: false
    });

});
