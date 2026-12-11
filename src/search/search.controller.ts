import { Controller, Get, Query } from '@nestjs/common';
import { SearchService } from './search.service';
import { SearchDto } from './dto/find.search.dto';
import { FindLocationCountDto } from './dto/find.location-count.dto';

@Controller('search')
export class SearchController {
  constructor(private readonly searchSerivce: SearchService) {}

  @Get()
  searchData(@Query() dto: SearchDto) {
    return this.searchSerivce.searchData(dto);
  }

  @Get('location-count')
  loctionByCount(@Query() dto: FindLocationCountDto) {
    return this.searchSerivce.locationByCount(dto);
  }

  @Get('analyze')
  analye(@Query('text') text: string) {
    return this.searchSerivce.analyzeText('locations', text);
  }
}
