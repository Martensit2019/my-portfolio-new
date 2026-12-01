$(function() {

    $(".fancybox").fancybox({
        padding: 0,
        helpers: {
            overlay: {
                locked: false
            }
        }
    });




    // _______________
    //     1-вариант (без счётчика)
    //     $('.slider__inner').slick({
    //         // dots: true,
    //         lazyLoad: 'ondemand',
    //         slidesToShow: 3,
    //         slidesToScroll: 1
    //       });
    //       _________________________


    $(function() {
        $('.slider__inner').slick({
            slidesToShow: 3,
            slidesToScroll: 1,
            responsive: [{
                    breakpoint: 1000,
                    settings: {
                        slidesToShow: 2,
                        slidesToScroll: 1
                    }
                },
                {
                    breakpoint: 650,
                    settings: {
                        slidesToShow: 1,
                        slidesToScroll: 1
                    }
                }
            ]
        });

        $(".slider__inner").on('afterChange', function(event, slick, currentSlide) {
            $("#cp").text(currentSlide + 1);
        });
    });





});